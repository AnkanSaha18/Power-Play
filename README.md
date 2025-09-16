# PowerPlay - Sustainable Energy Behavior

A comprehensive web-based feedback system designed to motivate sustainable energy behavior through real-time monitoring, AI-powered insights, and intuitive visualizations. This project implements Jakob's 10 usability heuristics and provides a professional framework for energy consumption tracking and analysis.

![PowerPlay Dashboard](abstract_dashboard.png)

## 🌟 Features

### Core Functionality
- **Real-time Energy Monitoring**: Live tracking of household energy consumption
- **Machine Learning Predictions**: AI-powered forecasting using ensemble models
- **Dynamic Visualizations**: Interactive charts and graphs for energy patterns
- **Smart Insights**: Personalized recommendations for energy optimization
- **Device-specific Tracking**: Monitor individual appliances (AC, washing machine, rice cooker, etc.)
- **CSV Data Export**: Download consumption data for further analysis

### Technical Excellence
- **Responsive Design**: Optimized for all devices (desktop, tablet, mobile)
- **Dark Blue Theme**: Professional color scheme with excellent contrast
- **Real-time Updates**: WebSocket-based live data streaming
- **Professional UI/UX**: Implements Jakob's 10 usability heuristics
- **Scalable Architecture**: Modular design for easy customization

### Deployment Ready
- **GitHub Actions**: Automated CI/CD pipeline
- **Heroku Integration**: One-click deployment configuration
- **Production Optimized**: Gunicorn WSGI server with eventlet workers

## 🏗️ Architecture

```
PowerPlay/
├── backend/
│   └── app.py              # Flask application with ML integration
├── static/
│   ├── css/
│   │   └── style.css       # Dark-blue responsive stylesheet
│   └── js/
│       └── app.js          # Frontend JavaScript with real-time features
├── templates/
│   └── index.html          # Main dashboard template
├── data/                   # CSV data storage
├── .github/workflows/      # GitHub Actions deployment
├── requirements.txt        # Python dependencies
├── Procfile               # Heroku deployment configuration
├── runtime.txt            # Python version specification
└── README.md              # This file
```

## 🚀 Quick Start

### Prerequisites
- Python 3.9+
- Modern web browser
- Git (for deployment)

### Local Development

1. **Clone the repository**
   ```bash
   git clone <your-repository-url>
   cd energy-feedback-system
   ```

2. **Install dependencies**
   ```bash
   pip install -r requirements.txt
   ```

3. **Run the application**
   ```bash
   cd backend
   python app.py
   ```

4. **Access the application**
   Open your browser and navigate to: `http://localhost:5001`

### Production Deployment

#### Deploy to Heroku
1. **Create a Heroku app**
   ```bash
   heroku create your-app-name
   ```

2. **Set environment variables**
   ```bash
   heroku config:set FLASK_ENV=production
   heroku config:set SECRET_KEY=your-secret-key
   ```

3. **Deploy**
   ```bash
   git push heroku main
   ```

#### GitHub Actions (Automatic Deployment)
1. Add these secrets to your GitHub repository:
   - `HEROKU_API_KEY`: Your Heroku API key
   - `HEROKU_APP_NAME`: Your Heroku app name
   - `HEROKU_EMAIL`: Your Heroku account email

2. Push to the `main` branch to trigger automatic deployment

## 📊 Machine Learning Model

The system uses your pre-trained ensemble model (`avg_ensemble_model.pkl`) for energy consumption predictions:

### Model Features
- **Input Features**: Current consumption, hour of day, day of week, weekend indicator
- **Prediction Target**: Next-hour energy consumption
- **Model Type**: Ensemble model (trained from your research notebook)
- **Real-time Processing**: Predictions update every 5 seconds

### Integration Details
```python
# Model loading and prediction
model = joblib.load('../avg_ensemble_model.pkl')
features = np.array([[current_total, hour, day_of_week, is_weekend]])
prediction = model.predict(features)[0]
```

## 🎨 Design & Usability

### Jakob's 10 Usability Heuristics Implementation

1. **Visibility of System Status**
   - Real-time connection status indicator
   - Live usage updates with timestamps
   - Loading states and progress indicators

2. **Match Between System and Real World**
   - Familiar energy meter metaphors
   - Device names and icons match real appliances
   - Natural language in insights and tips

3. **User Control and Freedom**
   - Data export functionality
   - Customizable time ranges for charts
   - Device limit setting controls

4. **Consistency and Standards**
   - Consistent color coding for devices
   - Standard icons and navigation patterns
   - Uniform styling across all components

5. **Error Prevention**
   - Form validation for limit setting
   - Confirmation dialogs for critical actions
   - Clear input field requirements

6. **Recognition Rather Than Recall**
   - Visual device indicators
   - Persistent navigation menu
   - Clear section headings and labels

7. **Flexibility and Efficiency of Use**
   - Keyboard shortcuts support
   - Quick action buttons
   - Responsive mobile interface

8. **Aesthetic and Minimalist Design**
   - Clean dark-blue theme
   - Focused information hierarchy
   - Minimal cognitive load

9. **Help Users Recognize, Diagnose, and Recover from Errors**
   - Clear error messages
   - Contextual help tooltips
   - Graceful degradation for network issues

10. **Help and Documentation**
    - Intuitive interface requiring minimal learning
    - Contextual insights and tips
    - Clear visual feedback for all actions

### Color Palette
- **Primary Dark**: `#0f172a`
- **Primary Blue**: `#1e293b`
- **Secondary Blue**: `#334155`
- **Accent Blue**: `#3b82f6`
- **Success Green**: `#10b981`
- **Warning Orange**: `#f59e0b`
- **Error Red**: `#ef4444`

## 📱 Responsive Design

The application is fully responsive and optimized for:
- **Desktop**: Full dashboard experience with all charts
- **Tablet**: Adaptive grid layouts with touch-friendly controls
- **Mobile**: Stacked layout with swipe gestures and mobile-optimized interactions

## 📈 Data Management

### CSV Storage Structure
```csv
timestamp,global_active_power,device_1_power,device_2_power,device_3_power,voltage,prediction
2024-01-15T10:30:00,450.5,150.2,67.3,150.0,230.5,425.8
```

### Data Privacy
- All data stored locally in CSV format
- No external data transmission without user consent
- User-controlled data export and download

## 🔧 Customization

### Adding New Devices
1. Update the device configuration in `backend/app.py`:
   ```python
   device_types = {
       'new_device': {
           'name': 'New Device',
           'color': '#your-color'
       }
   }
   ```

2. Add device styling in `static/css/style.css`:
   ```css
   .device-indicator.new-device { 
       background: #your-color; 
   }
   ```

### Modifying Insights
Update the insights generation logic in the `/api/insights` endpoint to customize recommendations and tips.

### Theme Customization
Modify CSS custom properties in `style.css` to change the color scheme:
```css
:root {
    --primary-dark: #your-dark-color;
    --accent-blue: #your-accent-color;
    /* ... other variables */
}
```

## 🧪 Testing

### Manual Testing Checklist
- [ ] Real-time data updates working
- [ ] Charts displaying correctly
- [ ] Responsive design on mobile devices
- [ ] Data export functionality
- [ ] Device limit setting
- [ ] Error handling and recovery

### Automated Testing (Future Enhancement)
```bash
# Add test commands here when implemented
python -m pytest tests/
```

## 📚 Research Integration

This project is based on the research notebook `energy-consumption-time-series-forecasting.ipynb` which includes:
- Data preprocessing techniques
- Model training and validation
- Feature engineering approaches
- Performance evaluation metrics

## 🚧 Future Enhancements

### Planned Features
- [ ] Database integration (PostgreSQL/MongoDB)
- [ ] User authentication and multi-user support
- [ ] Advanced analytics dashboard
- [ ] Mobile app development
- [ ] IoT device integration
- [ ] Machine learning model retraining pipeline

### Framework Extensions
- [ ] Plugin architecture for new device types
- [ ] REST API documentation
- [ ] WebSocket API for third-party integrations
- [ ] Advanced data visualization options

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/new-feature`)
3. Commit your changes (`git commit -am 'Add new feature'`)
4. Push to the branch (`git push origin feature/new-feature`)
5. Create a Pull Request

## 📄 License

This project is developed for research purposes. Please ensure appropriate licensing for production use.

## 🙏 Acknowledgments

- **Samsung Digital Wellbeing**: Inspiration for the user interface design
- **UCI Machine Learning Repository**: Household power consumption dataset
- **Flask Community**: Excellent web framework and documentation
- **Chart.js**: Beautiful and responsive charting library

## 📞 Support

For questions, issues, or suggestions:
1. Open an issue on GitHub
2. Check the documentation in this README
3. Review the code comments for implementation details



## To run in my local machine
   ```bash
      cd backend
      flask run
   ```

---

**Built with ❤️ for sustainable energy behavior research**