import pandas as pd
from datetime import datetime

def change_year_in_csv(input_file, output_file, new_year=2025):
    """
    Read a CSV file and change the year in the Date column to a specified year.
    
    Parameters:
    input_file (str): Path to the input CSV file
    output_file (str): Path to the output CSV file
    new_year (int): The year to change to (default: 2025)
    """
    
    # Read the CSV file
    df = pd.read_csv(input_file)
    
    # Convert the Date column to datetime, handling the short year format
    # The format appears to be D/M/YY (day/month/2-digit year)
    df['Date'] = pd.to_datetime(df['Date'], format='%d/%m/%y')
    
    # Change the year to 2025
    df['Date'] = df['Date'].apply(lambda x: x.replace(year=new_year))
    
    # Format the date back to the original format but with 2025
    # Using the same format as input: D/M/YY
    df['Date'] = df['Date'].dt.strftime('%-d/%-m/%y')
    
    # For Windows compatibility (which doesn't support %-d and %-m), use this instead:
    # df['Date'] = df['Date'].dt.strftime('%d/%m/%y').str.replace(r'^0|(?<=/.)0', '', regex=True)
    
    # Save to new CSV file
    df.to_csv(output_file, index=False)
    
    print(f"Successfully converted dates from 2010 to {new_year}")
    print(f"New file saved as: {output_file}")
    
    # Display first few rows to verify
    print("\nFirst 5 rows of the converted data:")
    print(df.head())
    
    return df

# Main execution
if __name__ == "__main__":
    # Define file paths
    input_csv = "data2010.csv"
    output_csv = "data_2025.csv"
    
    try:
        # Run the conversion
        converted_df = change_year_in_csv(input_csv, output_csv)
        
        # Optional: Display some statistics
        print(f"\nTotal rows processed: {len(converted_df)}")
        print(f"Date range: {converted_df['Date'].min()} to {converted_df['Date'].max()}")
        
    except FileNotFoundError:
        print(f"Error: Could not find the file '{input_csv}'")
        print("Please make sure the file exists in the current directory.")
    except Exception as e:
        print(f"An error occurred: {e}")

# Alternative version without pandas (using only standard library)
def change_year_csv_standard(input_file, output_file, new_year=2025):
    """
    Alternative implementation using only Python standard library.
    """
    import csv
    from datetime import datetime
    
    with open(input_file, 'r') as infile, open(output_file, 'w', newline='') as outfile:
        reader = csv.reader(infile)
        writer = csv.writer(outfile)
        
        # Write header
        header = next(reader)
        writer.writerow(header)
        
        # Process each row
        for row in reader:
            # Parse the date (assuming format D/M/YY)
            date_parts = row[0].split('/')
            day = int(date_parts[0])
            month = int(date_parts[1])
            old_year = 2000 + int(date_parts[2])  # Convert 2-digit year to 4-digit
            
            # Create new date string with 2025
            new_date = f"{day}/{month}/{str(new_year)[2:]}"  # Use last 2 digits of new year
            
            # Update the row with new date
            row[0] = new_date
            writer.writerow(row)
    
    print(f"Successfully converted dates to {new_year} using standard library")
    print(f"New file saved as: {output_file}")

# Uncomment to use the standard library version instead:
# change_year_csv_standard("data.csv", "data_2025_standard.csv")