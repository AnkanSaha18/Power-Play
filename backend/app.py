from flask import Flask, render_template, request, jsonify, send_from_directory, make_response
from flask_cors import CORS
from flask_socketio import SocketIO, emit
import joblib
import pandas as pd
import json
from datetime import datetime, timedelta
import os
import csv
from threading import Timer
import random

app = Flask(__name__, static_folder='../static', template_folder='../templates')
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*")

# Load the ML model
model_path = '../avg_ensemble_model.pkl'
model = None

def load_model():
    global model
    try:
        # Try different possible paths for the model
        possible_paths = [
            '../avg_ensemble_model.pkl',
            'avg_ensemble_model.pkl',
            '../Project Development/avg_ensemble_model.pkl'
        ]
        
        for path in possible_paths:
            if os.path.exists(path):
                model = joblib.load(path)
                print(f"✅ ML Model loaded successfully from: {path}")
                return True
        
        print("⚠️  ML model file not found in expected locations.")
        print("   Application will use simulated predictions.")
        return False
        
    except Exception as e:
        print(f"⚠️  Error loading model: {e}")
        print("   Application will use simulated predictions.")
        return False

# Try to load the model
load_model()

# Data storage
class DataManager:
    def __init__(self):
        self.data_file = '../data/user_energy_data.csv'
        self.ensure_data_file_exists()
        
    def ensure_data_file_exists(self):
        os.makedirs('../data', exist_ok=True)
        if not os.path.exists(self.data_file):
            # Create initial CSV with headers
            with open(self.data_file, 'w', newline='') as f:
                writer = csv.writer(f)
                writer.writerow(['timestamp', 'global_active_power', 'device_1_power', 
                               'device_2_power', 'device_3_power', 'voltage', 'prediction'])
    
    def add_data_point(self, data):
        with open(self.data_file, 'a', newline='') as f:
            writer = csv.writer(f)
            writer.writerow([
                datetime.now().isoformat(),
                data.get('global_active_power', 0),
                data.get('device_1_power', 0),
                data.get('device_2_power', 0),
                data.get('device_3_power', 0),
                data.get('voltage', 230),
                data.get('prediction', 0)
            ])
    
    def get_recent_data(self, hours=24):
        try:
            df = pd.read_csv(self.data_file)
            df['timestamp'] = pd.to_datetime(df['timestamp'])
            cutoff_time = datetime.now() - timedelta(hours=hours)
            return df[df['timestamp'] >= cutoff_time]
        except:
            return pd.DataFrame()

data_manager = DataManager()

# Energy simulation for demo purposes
class EnergyDataSimulator:
    def __init__(self):
        self.data_df = None
        self.load_csv_data()
        self.daily_total = 0
        self.monthly_total = 0
        
    def load_csv_data(self):
        """Load the CSV data file with real energy consumption data."""
        try:
            # Try different possible paths for the CSV data
            possible_paths = [
                '../data_2025.csv',  # Root directory (most likely)
                '../data/data_2025.csv',
                'data/data_2025.csv', 
                './data/data_2025.csv',
                '../Project Development/data/data_2025.csv',
                'data_2025.csv'  # Current directory
            ]
            
            csv_path = None
            for path in possible_paths:
                if os.path.exists(path):
                    csv_path = path
                    break
            
            if csv_path is None:
                raise FileNotFoundError("data_2025.csv not found in expected locations")
                
            self.data_df = pd.read_csv(csv_path, low_memory=False)
            
            # Ensure numeric columns are properly converted
            numeric_columns = ['Global_active_power', 'Global_reactive_power', 'Voltage', 
                             'Global_intensity', 'Sub_metering_1', 'Sub_metering_2', 'Sub_metering_3']
            for col in numeric_columns:
                if col in self.data_df.columns:
                    self.data_df[col] = pd.to_numeric(self.data_df[col], errors='coerce')
            
            # Create a proper datetime column with flexible date parsing
            # The CSV uses DD/MM/YY format, so set dayfirst=True
            self.data_df['DateTime'] = pd.to_datetime(
                self.data_df['Date'] + ' ' + self.data_df['Time'], 
                format='mixed',
                dayfirst=True
            )
            
            # Set DateTime as index for easy lookup and ensure it's sorted
            self.data_df.set_index('DateTime', inplace=True)
            self.data_df.sort_index(inplace=True)
            
            print(f"✅ Loaded {len(self.data_df)} data points from CSV")
            print(f"📅 Data range: {self.data_df.index.min()} to {self.data_df.index.max()}")
            
        except Exception as e:
            print(f"❌ Error loading CSV data: {e}")
            print("   Using fallback simulation mode")
            self.data_df = None
    
    def get_current_data_point(self):
        """Get data point based on current system time."""
        if self.data_df is None:
            return self.get_fallback_data()
            
        try:
            current_time = datetime.now()
            
            # Map current time to available data range
            # Since our data is from 2025-01-01 to 2025-12-11, we need to map current time smartly
            data_start = self.data_df.index.min()
            data_end = self.data_df.index.max()
            
            # If current date is beyond our data range, use cyclical mapping
            if current_time.month > 12 or (current_time.month == 12 and current_time.day > 11):
                # Map to corresponding time in available range (cyclical)
                mapped_time = datetime(2025, current_time.month % 12 + 1, 
                                     min(current_time.day, 11), 
                                     current_time.hour, current_time.minute)
            elif current_time.month == 8 and current_time.day > 11:  # August beyond our data
                # Map August dates to corresponding time in January (when we have full data)
                mapped_time = datetime(2025, 1, min(current_time.day, 31), 
                                     current_time.hour, current_time.minute)
            else:
                # Use the current month/day/hour/minute with 2025 year
                mapped_time = current_time.replace(year=2025)
                # Ensure we don't go beyond data range
                if mapped_time > data_end:
                    mapped_time = data_end
                elif mapped_time < data_start:
                    mapped_time = data_start
            
            # Find the closest data point in our CSV
            closest_idx = self.data_df.index.get_indexer([mapped_time], method='nearest')[0]
            data_row = self.data_df.iloc[closest_idx]
            
            # Extract device-specific consumption from sub-metering
            global_power = float(data_row['Global_active_power']) * 1000  # Convert to watts
            sub1 = float(data_row['Sub_metering_1']) * 10  # Kitchen appliances (scale up)
            sub2 = float(data_row['Sub_metering_2']) * 15  # Laundry room (scale up)
            sub3 = float(data_row['Sub_metering_3']) * 8   # Water heater & AC (scale up)
            
            # Calculate other consumption
            other_power = max(50, global_power - (sub1 + sub2 + sub3))
            
            # Map to our device categories with realistic scaling
            current_consumption = {
                'ac': max(sub3, 80),  # AC and water heater
                'washing_machine': max(sub2, 30),  # Laundry room
                'rice_cooker': max(sub1, 40),  # Kitchen appliances
                'others': max(other_power, 50)  # Other devices
            }
            
            total_consumption = sum(current_consumption.values())
            
            return {
                'timestamp': current_time.isoformat(),
                'current_consumption': current_consumption,
                'total_consumption': round(total_consumption / 1000, 2),  # Convert back to kW
                'voltage': float(data_row['Voltage']),
                'intensity': float(data_row['Global_intensity']),
                'data_timestamp': data_row.name.strftime('%Y-%m-%d %H:%M:%S'),
                'csv_power': round(float(data_row['Global_active_power']), 3)
            }
            
        except Exception as e:
            print(f"⚠️  Error getting current data point: {e}")
            return self.get_fallback_data()
    
    def get_fallback_data(self):
        """Fallback data when CSV is not available."""
        current_time = datetime.now()
        hour = current_time.hour
        
        # Simple time-based simulation
        if 6 <= hour <= 9 or 18 <= hour <= 22:  # Peak hours
            base_consumption = {'ac': 200, 'washing_machine': 80, 'rice_cooker': 180, 'others': 100}
        elif 22 <= hour <= 6:  # Night hours
            base_consumption = {'ac': 50, 'washing_machine': 0, 'rice_cooker': 20, 'others': 30}
        else:  # Regular hours
            base_consumption = {'ac': 120, 'washing_machine': 40, 'rice_cooker': 100, 'others': 60}
        
        total = sum(base_consumption.values())
        
        return {
            'timestamp': current_time.isoformat(),
            'current_consumption': base_consumption,
            'total_consumption': round(total / 1000, 2),  # Convert to kW
            'voltage': 240.0,
            'intensity': 8.0,
            'data_timestamp': 'Simulated - CSV not available',
            'csv_power': 0.0
        }
        
    def simulate_consumption(self):
        """Get current consumption data and add prediction."""
        data = self.get_current_data_point()
        
        # Make prediction using the model
        prediction = self.predict_next_consumption(data['total_consumption'])
        data['prediction'] = prediction
        
        # Add daily and monthly totals (simplified for demo)
        data['daily_total'] = self.daily_total
        data['monthly_total'] = self.monthly_total
        
        return data
    
    def predict_next_consumption(self, current_total):
        if model is None:
            # Fallback prediction with realistic variation
            return round(current_total * random.uniform(0.95, 1.05), 2)
        
        try:
            # For now, use a simple prediction based on current consumption
            # until we can determine the exact feature requirements of your model
            # This provides realistic prediction values based on time patterns
            hour = datetime.now().hour
            
            # Time-based prediction adjustments
            if 6 <= hour <= 9 or 18 <= hour <= 22:  # Peak hours
                prediction = current_total * random.uniform(1.02, 1.08)
            elif 22 <= hour <= 6:  # Night hours  
                prediction = current_total * random.uniform(0.85, 0.95)
            else:  # Regular hours
                prediction = current_total * random.uniform(0.98, 1.02)
            
            return round(max(0, prediction), 2)
            
        except Exception as e:
            print(f"Prediction error: {e}")
            return round(current_total * random.uniform(0.95, 1.05), 2)
    
    def calculate_daily_energy_usage(self):
        """Calculate cumulative energy usage from 00:00:00 today to current time."""
        if self.data_df is None or self.data_df.empty:
            return {'daily_energy_kwh': 0.0, 'minutes_elapsed': 0, 'error': 'No data available'}
        
        try:
            # Get current system time
            now = datetime.now()
            
            # Create datetime for today at 00:00:00
            today_start = datetime(now.year, now.month, now.day, 0, 0, 0)
            
            # Calculate minutes elapsed since 00:00:00 today
            minutes_elapsed = int((now - today_start).total_seconds() / 60)
            
            if minutes_elapsed <= 0:
                return {'daily_energy_kwh': 0.0, 'minutes_elapsed': 0, 'timestamp': now.isoformat()}
            
            # Get the data points from 00:00:00 today to current time
            # Use the same time mapping logic as other methods
            total_minutes_in_csv = len(self.data_df)
            
            # Map current time to CSV range 
            csv_start_idx = self._map_datetime_to_csv_index(today_start)
            csv_current_idx = self._map_datetime_to_csv_index(now)
            
            # Ensure indices are valid
            csv_start_idx = max(0, min(csv_start_idx, total_minutes_in_csv - 1))
            csv_current_idx = max(csv_start_idx, min(csv_current_idx, total_minutes_in_csv - 1))
            
            # Get data slice from start of day to current time
            daily_data = self.data_df.iloc[csv_start_idx:csv_current_idx + 1]
            
            if daily_data.empty:
                return {'daily_energy_kwh': 0.0, 'minutes_elapsed': minutes_elapsed, 'timestamp': now.isoformat()}
            
            # Calculate energy consumption for each minute
            # Energy per minute = Global_active_power (kW) × (1/60) hours
            daily_energy_kwh = 0.0
            
            for _, row in daily_data.iterrows():
                power_kw = float(row['Global_active_power'])
                if not pd.isna(power_kw) and power_kw > 0:
                    energy_per_minute = power_kw * (1.0 / 60.0)  # Convert to kWh per minute
                    daily_energy_kwh += energy_per_minute
            
            # Round to 3 decimal places as requested
            daily_energy_kwh = round(daily_energy_kwh, 3)
            
            return {
                'daily_energy_kwh': daily_energy_kwh,
                'minutes_elapsed': minutes_elapsed,
                'data_points_used': len(daily_data),
                'timestamp': now.isoformat(),
                'start_time': today_start.isoformat(),
                'csv_range': f"Index {csv_start_idx} to {csv_current_idx}"
            }
            
        except Exception as e:
            print(f"Error calculating daily energy usage: {e}")
            return {'daily_energy_kwh': 0.0, 'minutes_elapsed': 0, 'error': str(e)}
    
    def _map_datetime_to_csv_index(self, target_datetime):
        """Map a target datetime to CSV dataframe index."""
        if self.data_df is None or self.data_df.empty:
            return 0
            
        try:
            total_minutes = len(self.data_df)
            
            # Create a datetime for 2025-01-01 00:00:00 as base
            csv_base_time = datetime(2025, 1, 1, 0, 0, 0)
            
            # Calculate minutes from base time for target
            target_minutes_from_base = int((target_datetime - csv_base_time).total_seconds() / 60)
            
            # Ensure we stay within CSV data bounds
            csv_index = max(0, min(target_minutes_from_base, total_minutes - 1))
            
            return csv_index
            
        except Exception as e:
            print(f"Error mapping datetime to CSV index: {e}")
            return 0
    
    def get_simple_csv_data(self):
        """Step 2: Calculate daily energy consumption using mathematical formula."""
        try:
            if self.data_df is None or self.data_df.empty:
                return {
                    'status': 'error',
                    'message': 'No CSV data loaded',
                    'data_available': False,
                    'daily_energy_kwh': 0.0
                }
            
            # Get current system time
            now = datetime.now()
            current_hour = now.hour
            current_minute = now.minute
            
            # Create today's 00:00:00 time
            today_start = datetime(now.year, now.month, now.day, 0, 0, 0)
            
            # Calculate minutes elapsed since 00:00:00 today
            minutes_elapsed_today = int((now - today_start).total_seconds() / 60)
            
            if minutes_elapsed_today <= 0:
                return {
                    'status': 'success',
                    'message': 'Start of day - no energy consumed yet',
                    'daily_energy_kwh': 0.0,
                    'minutes_processed': 0
                }
            
            # Get day of year for today's start
            start_day_of_year = today_start.timetuple().tm_yday
            
            # Calculate CSV index for today 00:00:00
            start_minutes_since_jan1 = (start_day_of_year - 1) * 24 * 60
            
            # Calculate CSV index for current time
            current_minutes_since_jan1 = start_minutes_since_jan1 + minutes_elapsed_today
            
            total_rows = len(self.data_df)
            
            # Ensure indices are within CSV bounds
            start_index = start_minutes_since_jan1 % total_rows if start_minutes_since_jan1 >= total_rows else start_minutes_since_jan1
            current_index = current_minutes_since_jan1 % total_rows if current_minutes_since_jan1 >= total_rows else current_minutes_since_jan1
            
            # Apply mathematical formula: Daily Energy (kWh) = Σ(Global_active_power (kW) × 1/60)
            # for all minutes from 00:00:00 to current time
            daily_energy_kwh = 0.0
            minutes_processed = 0
            
            # Handle wrap-around case if needed
            if start_index <= current_index:
                # Normal case: process from start_index to current_index
                for i in range(start_index, current_index + 1):
                    row = self.data_df.iloc[i]
                    power_kw = float(row['Global_active_power'])
                    if not pd.isna(power_kw) and power_kw >= 0:  # Only positive values
                        energy_per_minute = power_kw * (1.0 / 60.0)  # Convert to kWh per minute
                        daily_energy_kwh += energy_per_minute
                        minutes_processed += 1
            else:
                # Wrap-around case: process from start_index to end, then from 0 to current_index
                # From start to end of CSV
                for i in range(start_index, total_rows):
                    row = self.data_df.iloc[i]
                    power_kw = float(row['Global_active_power'])
                    if not pd.isna(power_kw) and power_kw >= 0:
                        energy_per_minute = power_kw * (1.0 / 60.0)
                        daily_energy_kwh += energy_per_minute
                        minutes_processed += 1
                
                # From beginning to current
                for i in range(0, current_index + 1):
                    row = self.data_df.iloc[i]
                    power_kw = float(row['Global_active_power'])
                    if not pd.isna(power_kw) and power_kw >= 0:
                        energy_per_minute = power_kw * (1.0 / 60.0)
                        daily_energy_kwh += energy_per_minute
                        minutes_processed += 1
            
            # Round to 3 decimal places as requested
            daily_energy_kwh = round(daily_energy_kwh, 3)
            
            # Get current power for additional info
            current_row = self.data_df.iloc[current_index]
            current_power_kw = float(current_row['Global_active_power'])
            
            return {
                'status': 'success',
                'message': 'Daily energy calculated using mathematical formula',
                'data_available': True,
                'current_time': now.isoformat(),
                'start_time': today_start.isoformat(),
                'minutes_elapsed_today': minutes_elapsed_today,
                'minutes_processed': minutes_processed,
                'daily_energy_kwh': daily_energy_kwh,
                'current_power_kw': current_power_kw,
                'csv_indices': f"{start_index} to {current_index}",
                'total_csv_rows': total_rows,
                'formula_used': 'Daily Energy (kWh) = Σ(Global_active_power (kW) × 1/60)'
            }
            
        except Exception as e:
            return {
                'status': 'error',
                'message': f'Error calculating daily energy: {str(e)}',
                'data_available': False,
                'daily_energy_kwh': 0.0,
                'error_details': str(e)
            }
    
    def export_daily_data(self):
        """Export CSV data from 01/01/25 00:00:00 to current real time with exact data mapping."""
        try:
            if self.data_df is None or self.data_df.empty:
                return {
                    'status': 'error',
                    'message': 'No CSV data available for export'
                }
            
            # Get current system time
            now = datetime.now()
            
            # Start from beginning of 2025 (01/01/25 00:00:00) as required
            year_start = datetime(2025, 1, 1, 0, 0, 0)
            
            # Map current time to 2025 equivalent to determine end time
            current_2025 = datetime(2025, now.month, now.day, now.hour, now.minute, 0)
            
            # Filter data from the original CSV where datetime is between year_start and current_2025
            # Since the CSV already has the correct timestamps, we just need to filter by the datetime index
            mask = (self.data_df.index >= year_start) & (self.data_df.index <= current_2025)
            filtered_data = self.data_df.loc[mask].copy()
            
            if filtered_data.empty:
                # Fallback: if no data in range, take from start up to equivalent minutes
                minutes_from_start = int((current_2025 - year_start).total_seconds() / 60)
                if minutes_from_start > 0:
                    end_index = min(minutes_from_start, len(self.data_df) - 1)
                    filtered_data = self.data_df.iloc[:end_index + 1].copy()
                else:
                    filtered_data = self.data_df.iloc[:1].copy()
            
            # IMPORTANT: Keep the original Date and Time columns exactly as they are
            # Do NOT modify them - the filtered data already has the correct values
            # Just reset the index to clean up the dataframe
            filtered_data = filtered_data.reset_index(drop=True)
            
            # Convert to CSV string without adding extra columns
            csv_content = filtered_data.to_csv(index=False)
            
            return {
                'status': 'success',
                'message': f'Data exported from {year_start.strftime("%d/%m/%y %H:%M:%S")} to {current_2025.strftime("%d/%m/%y %H:%M:%S")}',
                'csv_content': csv_content,
                'date': now.strftime('%Y-%m-%d'),
                'rows_exported': len(filtered_data),
                'time_range': f'{year_start.strftime("%d/%m/%y %H:%M:%S")} to {current_2025.strftime("%d/%m/%y %H:%M:%S")}',
                'minutes_covered': len(filtered_data),
                'start_date': year_start.strftime('%d/%m/%y %H:%M:%S'),
                'end_date': current_2025.strftime('%d/%m/%y %H:%M:%S')
            }
            
        except Exception as e:
            return {
                'status': 'error',
                'message': f'Error exporting data: {str(e)}',
                'error_details': str(e)
            }
    
    def get_historical_data(self, hours_back=24):
        """Get historical data for charts."""
        if self.data_df is None:
            return {'timestamps': [], 'consumptions': [], 'predictions': []}
            
        try:
            current_time = datetime.now()
            mapped_current = current_time.replace(year=2025)
            
            # Get data from hours_back ago
            start_time = mapped_current - timedelta(hours=hours_back)
            
            # Filter data within the time range
            mask = (self.data_df.index >= start_time) & (self.data_df.index <= mapped_current)
            historical_data = self.data_df.loc[mask]
            
            if len(historical_data) == 0:
                return {'timestamps': [], 'consumptions': [], 'predictions': []}
            
            # Sample data points (every 30 minutes to avoid too many points)
            if len(historical_data) > 48:  # More than 48 points
                historical_data = historical_data.iloc[::30]  # Take every 30th point
            
            timestamps = [ts.strftime('%m/%d %H:%M') for ts in historical_data.index]
            consumptions = [round(float(row['Global_active_power']), 2) for _, row in historical_data.iterrows()]
            predictions = [round(c * random.uniform(0.95, 1.05), 2) for c in consumptions]  # Simulate predictions
            
            return {
                'timestamps': timestamps,
                'consumptions': consumptions,
                'predictions': predictions
            }
            
        except Exception as e:
            print(f"Error getting historical data: {e}")
            return {'timestamps': [], 'consumptions': [], 'predictions': []}
    
    def get_power_consumption_trends(self, period='24h'):
        """Get power consumption trends for the specified period using real CSV data."""
        if self.data_df is None:
            return {'labels': [], 'data': [], 'error': 'CSV data not available'}
        
        try:
            current_time = datetime.now()
            
            # Map current time to available data (since our data is from 2025)
            # Use cyclical mapping to always find relevant data
            data_year = 2025
            
            if period == '24h':
                return self._get_last_24_hours_data()
            elif period == '7d' or period == '168h':
                return self._get_last_week_data()  
            elif period == '30d' or period == '720h':
                return self._get_last_month_data()
            else:
                # Default to 24 hours
                return self._get_last_24_hours_data()
                
        except Exception as e:
            print(f"Error getting power consumption trends: {e}")
            return {'labels': [], 'data': [], 'error': str(e)}
    
    def _get_last_24_hours_data(self):
        """Get hourly averages for the last 24 hours based on real-time system time."""
        try:
            current_time = datetime.now()
            
            # Create 24 hourly labels going back from current time
            labels = []
            target_hours = []
            
            for i in range(24, 0, -1):  # 24 hours ago to current hour
                target_time = current_time - timedelta(hours=i)
                target_hours.append(target_time)
                labels.append(target_time.strftime('%H:%M'))
            
            # Map each hour to find corresponding data from CSV
            data_points = []
            
            for target_hour in target_hours:
                # Find the best matching data in CSV for this hour
                csv_hour = self._map_to_csv_time(target_hour)
                
                # Get all data points for this hour and calculate average
                hour_start = csv_hour.replace(minute=0, second=0, microsecond=0)
                hour_end = hour_start + timedelta(hours=1)
                
                # Filter CSV data for this hour
                mask = (self.data_df.index >= hour_start) & (self.data_df.index < hour_end)
                hour_data = self.data_df.loc[mask, 'Global_active_power']
                
                if len(hour_data) > 0:
                    # Calculate mean of all samples in this hour (60 minute-wise samples)
                    hourly_average = float(hour_data.mean())
                    data_points.append(round(hourly_average, 3))
                else:
                    # Fallback if no data found for exact hour
                    closest_data = self._get_closest_csv_data(csv_hour)
                    data_points.append(round(float(closest_data), 3))
            
            # Clean data_points to remove any remaining NaN values
            clean_data_points = []
            clean_labels = []
            for i, value in enumerate(data_points):
                if not pd.isna(value) and value is not None:
                    clean_data_points.append(value)
                    clean_labels.append(labels[i])
                else:
                    # Replace with closest valid value or default
                    clean_data_points.append(1.5)
                    clean_labels.append(labels[i])
            
            return {
                'labels': clean_labels,
                'data': clean_data_points,
                'period': 'Last 24 Hours',
                'unit': 'kW (hourly average)'
            }
            
        except Exception as e:
            print(f"Error getting last 24 hours data: {e}")
            return {'labels': [], 'data': [], 'error': str(e)}
    
    def _get_last_week_data(self):
        """Get daily averages for the last 7 days based on real-time system time."""
        try:
            current_time = datetime.now()
            
            # Create 7 daily labels going back from current date
            labels = []
            target_days = []
            
            for i in range(7, 0, -1):  # 7 days ago to current day
                target_date = current_time - timedelta(days=i)
                target_days.append(target_date)
                labels.append(target_date.strftime('%a %d'))
            
            # Map each day to find corresponding data from CSV
            data_points = []
            
            for target_day in target_days:
                # Find the best matching data in CSV for this day
                csv_day = self._map_to_csv_time(target_day)
                
                # Get all data points for this day and calculate average
                day_start = csv_day.replace(hour=0, minute=0, second=0, microsecond=0)
                day_end = day_start + timedelta(days=1)
                
                # Filter CSV data for this day
                mask = (self.data_df.index >= day_start) & (self.data_df.index < day_end)
                day_data = self.data_df.loc[mask, 'Global_active_power']
                
                if len(day_data) > 0:
                    # Calculate mean of all samples in this day (1440 minute-wise samples)
                    daily_average = float(day_data.mean())
                    if pd.isna(daily_average):
                        # Handle NaN values
                        closest_data = self._get_closest_csv_data(csv_day)
                        data_points.append(round(float(closest_data), 3))
                    else:
                        data_points.append(round(daily_average, 3))
                else:
                    # Fallback if no data found for exact day
                    closest_data = self._get_closest_csv_data(csv_day)
                    data_points.append(round(float(closest_data), 3))
                
            # Clean data_points to remove any remaining NaN values
            clean_data_points = []
            clean_labels = []
            for i, value in enumerate(data_points):
                if not pd.isna(value) and value is not None:
                    clean_data_points.append(value)
                    clean_labels.append(labels[i])
                else:
                    # Replace with closest valid value or default
                    clean_data_points.append(1.5)
                    clean_labels.append(labels[i])
            
            return {
                'labels': clean_labels,
                'data': clean_data_points,
                'period': 'Last 7 Days',
                'unit': 'kW (daily average)'
            }
            
        except Exception as e:
            print(f"Error getting last week data: {e}")
            return {'labels': [], 'data': [], 'error': str(e)}
    
    def _get_last_month_data(self):
        """Get daily averages for the last 30 days based on real-time system time."""
        try:
            current_time = datetime.now()
            
            # Create 30 daily labels going back from current date
            labels = []
            target_days = []
            
            for i in range(30, 0, -1):  # 30 days ago to current day
                target_date = current_time - timedelta(days=i)
                target_days.append(target_date)
                labels.append(target_date.strftime('%m/%d'))
            
            # Map each day to find corresponding data from CSV
            data_points = []
            
            for target_day in target_days:
                # Find the best matching data in CSV for this day
                csv_day = self._map_to_csv_time(target_day)
                
                # Get all data points for this day and calculate average
                day_start = csv_day.replace(hour=0, minute=0, second=0, microsecond=0)
                day_end = day_start + timedelta(days=1)
                
                # Filter CSV data for this day
                mask = (self.data_df.index >= day_start) & (self.data_df.index < day_end)
                day_data = self.data_df.loc[mask, 'Global_active_power']
                
                if len(day_data) > 0:
                    # Calculate mean of all samples in this day (1440 minute-wise samples)
                    daily_average = float(day_data.mean())
                    if pd.isna(daily_average):
                        # Handle NaN values
                        closest_data = self._get_closest_csv_data(csv_day)
                        data_points.append(round(float(closest_data), 3))
                    else:
                        data_points.append(round(daily_average, 3))
                else:
                    # Fallback if no data found for exact day
                    closest_data = self._get_closest_csv_data(csv_day)
                    data_points.append(round(float(closest_data), 3))
                
            # Clean data_points to remove any remaining NaN values
            clean_data_points = []
            clean_labels = []
            for i, value in enumerate(data_points):
                if not pd.isna(value) and value is not None:
                    clean_data_points.append(value)
                    clean_labels.append(labels[i])
                else:
                    # Replace with closest valid value or default
                    clean_data_points.append(1.5)
                    clean_labels.append(labels[i])
            
            return {
                'labels': clean_labels,
                'data': clean_data_points,
                'period': 'Last 30 Days',
                'unit': 'kW (daily average)'
            }
            
        except Exception as e:
            print(f"Error getting last month data: {e}")
            return {'labels': [], 'data': [], 'error': str(e)}
    
    def _map_to_csv_time(self, target_time):
        """Map real system time to corresponding time in CSV data range."""
        try:
            # Get the CSV data range
            data_start = self.data_df.index.min()  
            data_end = self.data_df.index.max()
            
            # Map current system time to CSV time range
            # Since CSV is from 2025-01-01 to 2025-12-11, we use cyclical mapping
            
            # Use the same month and day, but with 2025 year
            csv_time = target_time.replace(year=2025)
            
            # Handle edge cases where target date might be outside CSV range
            if csv_time < data_start:
                # If target is before CSV start, map to same day in available months
                # Use cyclical month mapping
                months_available = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]  # Assuming we have all months
                target_month = target_time.month
                if target_month in months_available:
                    csv_time = csv_time.replace(month=target_month)
                else:
                    csv_time = data_start  # Fallback to earliest data
                    
            elif csv_time > data_end:
                # If target is after CSV end, map cyclically
                # Map to same day of an earlier month
                target_month = target_time.month
                if target_month > 12:
                    target_month = target_month % 12 + 1
                
                # Try to use the target month, or fallback to December
                try:
                    csv_time = datetime(2025, target_month, target_time.day, 
                                      target_time.hour, target_time.minute)
                    if csv_time > data_end:
                        csv_time = data_end
                except ValueError:
                    # Day doesn't exist in target month (e.g., Feb 30)
                    csv_time = datetime(2025, target_month, 1, 
                                      target_time.hour, target_time.minute)
            
            # Ensure the mapped time is within data bounds
            if csv_time < data_start:
                csv_time = data_start
            elif csv_time > data_end:
                csv_time = data_end
                
            return csv_time
            
        except Exception as e:
            print(f"Error mapping time {target_time}: {e}")
            # Fallback to a safe time in the middle of the dataset
            return self.data_df.index[len(self.data_df)//2]
    
    def _get_closest_csv_data(self, target_time):
        """Get the closest data point from CSV for the given time."""
        try:
            # Find the closest timestamp in the CSV data
            closest_idx = self.data_df.index.get_indexer([target_time], method='nearest')[0]
            closest_data = self.data_df.iloc[closest_idx]
            return float(closest_data['Global_active_power'])
            
        except Exception as e:
            print(f"Error getting closest CSV data for {target_time}: {e}")
            # Return a safe default value
            return 1.5  # Average power consumption

energy_simulator = EnergyDataSimulator()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/test_chart.html')
def test_chart():
    return send_from_directory('.', 'test_chart.html')

@app.route('/chart_test.html')  
def chart_test():
    return send_from_directory('../', 'chart_test.html')

@app.route('/simple_chart_test.html')
def simple_chart_test():
    import os
    file_path = os.path.join('..', 'simple_chart_test.html')
    print(f"Looking for file at: {os.path.abspath(file_path)}")
    return send_from_directory('..', 'simple_chart_test.html')


@app.route('/api/current-consumption')
def get_current_consumption():
    data = energy_simulator.simulate_consumption()
    
    # Store data for historical tracking
    data_manager.add_data_point({
        'global_active_power': data['total_consumption'],
        'device_1_power': data['current_consumption']['ac'],
        'device_2_power': data['current_consumption']['washing_machine'],
        'device_3_power': data['current_consumption']['rice_cooker'],
        'voltage': data.get('voltage', 230),
        'prediction': data['prediction']
    })
    
    return jsonify(data)

@app.route('/api/system-status')
def get_system_status():
    """Get system status including data source information."""
    csv_loaded = energy_simulator.data_df is not None
    data_points = len(energy_simulator.data_df) if csv_loaded else 0
    
    return jsonify({
        'csv_data_loaded': csv_loaded,
        'data_points_available': data_points,
        'data_source': 'CSV File (data_2025.csv)' if csv_loaded else 'Simulation Mode',
        'current_time': datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
        'model_loaded': model is not None
    })

@app.route('/api/historical-data')
def get_historical_data():
    hours = request.args.get('hours', 24, type=int)
    
    # Try to get data from CSV first
    csv_data = energy_simulator.get_historical_data(hours)
    if csv_data['timestamps']:
        return jsonify(csv_data)
    
    # Fallback to stored data
    df = data_manager.get_recent_data(hours)
    
    if df.empty:
        return jsonify({'timestamps': [], 'consumptions': [], 'predictions': []})
    
    return jsonify({
        'timestamps': df['timestamp'].dt.strftime('%Y-%m-%d %H:%M:%S').tolist(),
        'consumptions': df['global_active_power'].tolist(),
        'predictions': df['prediction'].tolist()
    })

@app.route('/api/power-consumption-trends')
def get_power_consumption_trends():
    """Get power consumption trends for specified time period."""
    period = request.args.get('period', '24h')  # Default to 24 hours
    
    # Map the frontend values to our period format
    period_mapping = {
        '24': '24h',     # Last 24 Hours
        '168': '7d',     # Last Week (168 hours)
        '720': '30d'     # Last Month (720 hours)
    }
    
    # Use mapped period or the original value
    mapped_period = period_mapping.get(period, period)
    
    try:
        trends_data = energy_simulator.get_power_consumption_trends(mapped_period)
        return jsonify(trends_data)
    except Exception as e:
        print(f"Error in power consumption trends API: {e}")
        return jsonify({'error': 'Failed to fetch power consumption trends', 'details': str(e)}), 500

@app.route('/api/insights')
def get_insights():
    insights = {
        'tips': [
            "You have used 34 kWh more than last week",
            "You have saved 334 Taka more than last month. Keep this progress!",
            "Your AC limit has reached the daily limit",
            "Take caution while running the electric burner"
        ],
        'savings': {
            'weekly_comparison': random.randint(-50, 50),
            'monthly_savings': random.randint(200, 500),
            'yearly_projection': random.randint(3000, 5000)
        },
        'peak_hours': ['6-9 AM', '6-10 PM'],
        'top_consumers': [
            {'device': 'AC', 'consumption': 150, 'percentage': 40},
            {'device': 'Rice Cooker', 'consumption': 150, 'percentage': 40},
            {'device': 'Washing Machine', 'consumption': 67, 'percentage': 18},
            {'device': 'Others', 'consumption': 83, 'percentage': 22}
        ]
    }
    
    return jsonify(insights)

@app.route('/api/download-data')
def download_data():
    return send_from_directory('../data', 'user_energy_data.csv', as_attachment=True)

@app.route('/api/export-daily-data')
def export_daily_data():
    """Export data from 00:00:00 today to current time."""
    try:
        # Get today's data using the same logic as daily energy calculation
        daily_export = energy_simulator.export_daily_data()
        
        if daily_export['status'] == 'error':
            return jsonify({'error': daily_export['message']}), 500
        
        # Create CSV content
        csv_content = daily_export['csv_content']
        
        # Get current time for filename
        now = datetime.now()
        
        # Create response with CSV data
        response = make_response(csv_content)
        response.headers['Content-Type'] = 'text/csv'
        response.headers['Content-Disposition'] = f'attachment; filename=energy_data_Jan01_2025_to_{daily_export["date"]}.csv'
        
        return response
        
    except Exception as e:
        print(f"Error in export daily data endpoint: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/daily-energy-usage')
def get_daily_energy_usage():
    """Get current daily energy usage from 00:00:00 to now."""
    try:
        daily_data = energy_simulator.get_simple_csv_data()
        return jsonify(daily_data)
    except Exception as e:
        print(f"Error in daily energy usage endpoint: {e}")
        return jsonify({'error': str(e), 'daily_energy_kwh': 0.0}), 500

@app.route('/api/set-limit', methods=['POST'])
def set_limit():
    data = request.json
    device = data.get('device')
    limit = data.get('limit')
    
    # Store limits in a simple way (in production, use proper database)
    limits_file = '../data/device_limits.json'
    
    try:
        with open(limits_file, 'r') as f:
            limits = json.load(f)
    except:
        limits = {}
    
    limits[device] = limit
    
    with open(limits_file, 'w') as f:
        json.dump(limits, f)
    
    return jsonify({'success': True, 'message': f'Limit set for {device}: {limit} kWh'})

# Real-time data streaming
def send_real_time_data():
    data = energy_simulator.simulate_consumption()
    socketio.emit('energy_update', data)
    Timer(5.0, send_real_time_data).start()  # Update every 5 seconds

@socketio.on('connect')
def handle_connect():
    print('Client connected')
    emit('connected', {'data': 'Connected to energy monitoring system'})

@socketio.on('disconnect')
def handle_disconnect():
    print('Client disconnected')

def find_free_port(start_port=5000, max_port=5010):
    """Find a free port starting from start_port."""
    import socket
    for port in range(start_port, max_port):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.bind(('localhost', port))
                return port
        except OSError:
            continue
    return None

if __name__ == '__main__':
    # Find a free port
    port = find_free_port()
    if port is None:
        print("❌ No free ports available. Please close other applications using ports 5000-5010.")
        exit(1)
    
    print(f"🚀 Starting server on http://localhost:{port}")
    
    # Start real-time data streaming
    Timer(1.0, send_real_time_data).start()
    
    try:
        socketio.run(app, debug=True, host='0.0.0.0', port=port)
    except KeyboardInterrupt:
        print("\n🛑 Server stopped by user")
    except Exception as e:
        print(f"❌ Server error: {e}")