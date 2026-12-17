# GwangLab ✨
### Your AI-Powered Korean Skincare Companion

GwangLab is an AI-powered mobile application inspired by Korean skincare (K-Beauty) principles. It helps users understand their facial skin condition through AI-assisted skin analysis and provides personalized skincare recommendations and routines.

The application combines computer vision, artificial intelligence, and personalized skincare insights to make skincare more accessible, informative, and easier to manage.

---

## 🌸 The Core Idea

Healthy, glowing skin starts with understanding your skin.

Everyone has different skincare needs. Some people experience oily skin around their forehead and nose while having dry or sensitive cheeks. Traditional skincare applications often classify skin into general categories without considering these differences.

**GwangLab aims to change this experience.**

Using facial landmark detection and image-based skin analysis, GwangLab evaluates different facial zones, identifies visible skin characteristics, and generates personalized skincare recommendations inspired by Korean beauty routines.

The goal is to create a smart skincare companion that helps users understand their skin, discover suitable skincare ingredients, and build consistent morning and evening routines.

---

## 🎯 The Problem We Solve

Choosing the right skincare products can be confusing. Many people depend on social media recommendations, online quizzes, or trial and error when selecting skincare products.

These approaches may not account for individual skin differences or specific facial zones.

GwangLab addresses this challenge by introducing:

- AI-assisted facial skin analysis.
- Individual facial zone evaluation.
- Visual skin condition representations.
- Five-axis Glass Skin scoring.
- Personalized AM and PM skincare routines.
- Ingredient-based skincare recommendations.
- Skin analysis history and progress tracking.

---

## ✨ Key Features

### 1. AI-Powered Facial Skin Scanner
- Capture facial images for skin analysis.
- Upload facial photographs for analysis.
- Facial alignment and image suitability checks.
- AI-assisted skin condition evaluation.

### 2. Facial Landmark Detection
- Uses MediaPipe Face Landmarker.
- Detects facial landmarks to identify important facial regions.
- Helps isolate the forehead, nose, cheeks, and under-eye areas.
- Supports zone-wise facial analysis.

### 3. Multi-Zone Skin Analysis
Analyzes different facial regions, including:

- **T-Zone:** Forehead and nose.
- **U-Zone:** Cheeks and chin.
- **Under-Eye Zone:** Area beneath the eyes.

This approach helps identify variations in visible skin characteristics across facial regions.

### 4. Glass Skin Score
Generates a five-axis skin analysis score based on:

- Luminosity
- Hydration and Sebum Balance
- Pore Texture
- Tone Evenness
- Redness

Scores provide an easy-to-understand representation of image-based skin analysis.

### 5. Interactive Skin Heatmaps
- Visual representation of facial skin characteristics.
- Highlights areas associated with redness, oiliness, and dehydration.
- Makes skin analysis results easier to understand.

### 6. AI-Powered Skincare Recommendations
Integrates Google's Gemini API to generate personalized skincare insights based on available skin analysis results.

### 7. Personalized Skincare Routines

**☀️ Morning Routine (AM)**
- Cleansing
- Hydration
- Moisturizing
- Sun protection

**🌙 Night Routine (PM)**
- Cleansing
- Targeted skincare
- Hydration
- Skin barrier maintenance

### 8. K-Beauty Ingredient Insights
Provides information about popular Korean skincare ingredients, including:

- Centella Asiatica
- Snail Mucin
- Niacinamide
- Hyaluronic Acid
- Ceramides

### 9. Skin Progress Tracking
Maintains previous skin analysis records to help users monitor changes in their skin condition over time.

---

## 🛠️ Technology Stack

| Category | Technology |
|---|---|
| Mobile Frontend | React Native |
| Development Framework | Expo |
| Programming Language | TypeScript |
| Backend | Node.js |
| Backend Framework | Express.js |
| Database | MongoDB Atlas |
| ODM | Mongoose |
| AI Integration | Google Gemini API |
| Computer Vision | MediaPipe Face Landmarker |
| Image Processing | React Native Image Processing / Canvas-based processing where supported |
| Authentication | JWT |
| Local Development | Expo CLI |
| Code Editor | Visual Studio Code |
| Version Control | Git and GitHub |

---

## ⚙️ How GwangLab Works

The application follows a structured workflow to analyze facial images and generate skincare insights.

**Step 1: User Registration and Login**

Users create an account or log in to access their personalized skincare experience.

**Step 2: Image Capture**

Users capture a facial photograph or select an existing image from their device gallery.

**Step 3: Image Calibration**

The application checks facial positioning, alignment, lighting, and image suitability.

**Step 4: Facial Landmark Detection**

MediaPipe Face Landmarker identifies facial landmarks to map important facial regions.

**Step 5: Skin Analysis**

The system evaluates facial regions using image-processing techniques and analyzes visible skin characteristics.

**Step 6: Diagnostic Scoring**

The application generates five-axis Glass Skin scores representing different skin parameters.

**Step 7: Visual Results**

Users receive skin analysis results through visual representations, facial heatmaps, and diagnostic scores.

**Step 8: AI Recommendations**

The Gemini API processes the available analysis information to generate personalized Korean skincare recommendations and AM/PM routines.

**Step 9: History and Progress**

Previous analysis records can be stored in MongoDB to support future progress tracking.

---

## 📱 Application Modules

| Module | Description |
|---|---|
| Welcome Screen | Introduces GwangLab and its skincare concept. |
| Login | Allows existing users to access their accounts. |
| Signup | Enables new users to register. |
| Home Screen | Provides access to the application's main features. |
| Skin Scanner | Captures or uploads facial images. |
| Skin Analysis | Processes facial regions and evaluates skin characteristics. |
| Results Screen | Displays Glass Skin scores and analysis insights. |
| AI Recommendations | Generates personalized skincare routines. |
| Profile | Manages user information and account details. |
| Scan History | Provides access to previous skin analysis records. |

---

## 🗄️ Database

GwangLab uses **MongoDB Atlas** as its cloud database and Mongoose as its object data modeling library.

The database is intended to manage:

- User account information.
- Authentication-related data.
- Skin analysis records.
- Facial analysis scores.
- Personalized skincare recommendations.
- Previous scan history.

MongoDB provides flexible document-based storage for managing user and skincare analysis information.

---

## 🚀 Getting Started

Follow these instructions to run GwangLab locally.

### Prerequisites

Make sure you have installed:

- Node.js (LTS version recommended).
- npm.
- Git.
- Visual Studio Code.
- Expo Go or an Android development environment.
- MongoDB Atlas account.
- Google Gemini API key.

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

Navigate to the project directory:

```bash
cd GwangLab
```

### 2. Install Mobile Application Dependencies

Navigate to the mobile application directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

### 3. Install Backend Dependencies

Open another terminal:

```bash
cd GwangLab/backend
```

Install dependencies:

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file inside the backend directory.

Add the following configuration:

```env
PORT=5000

MONGODB_URI=your_mongodb_connection_string

GEMINI_API_KEY=your_gemini_api_key

JWT_SECRET=your_jwt_secret
```

Replace the placeholder values with your actual credentials.

**Important:** Never upload your `.env` file or expose API keys and database credentials on GitHub.

### 5. Start the Backend Server

Inside the backend directory, execute:

```bash
npm start
```

Use the development command configured in your backend `package.json` if it differs.

### 6. Start the Mobile Application

Open another terminal in the frontend directory:

```bash
npx expo start
```

You can run the application using:

- Expo Go on a compatible mobile device.
- Android Emulator.
- iOS Simulator (on supported macOS environments).

Make sure your mobile application can communicate with your backend using the correct API base URL.

---

## 🔮 Future Enhancements

The following features can be introduced as the project develops:

- Advanced AI-powered skin analysis.
- Improved facial skin heatmap visualization.
- Skincare product catalogue.
- Product recommendations based on skin analysis.
- Detailed skin progress comparison.
- Downloadable skin analysis reports.
- Skincare reminders and notifications.
- AI skincare assistant chatbot.
- More advanced personalized skincare plans.

---

## 🎯 Expected Outcomes

GwangLab aims to deliver:

- A user-friendly and responsive mobile skincare application.
- AI-assisted facial skin analysis.
- Facial landmark detection and zone-wise analysis.
- Five-axis Glass Skin diagnostic scoring.
- Visual skin analysis representations.
- Personalized Korean skincare routines.
- Ingredient insights and skincare recommendations.
- Secure user authentication and cloud-based data storage.
- A foundation for tracking skincare progress.

---

## ⚠️ Disclaimer

GwangLab is a cosmetic skincare analysis and wellness application. Its image-based analysis provides indicative results and should not be considered a medical diagnosis.

Lighting conditions, image quality, camera characteristics, and other factors may affect analysis results. The application does not replace professional dermatological consultation or medical advice.

---

## 👩‍💻 Developed By

**Janhavi Prashant Shigwan**

FYMCA – Division B  
Roll Number: 26MCA099  
Academic Year: 2026–2027

**Project Guide:** Ms. Mansi Rajapurkar

---

## 📚 References

- [React Native Documentation](https://reactnative.dev/docs/getting-started)
- [Expo Documentation](https://docs.expo.dev/)
- [TypeScript Documentation](https://www.typescriptlang.org/docs/)
- [Node.js Documentation](https://nodejs.org/docs/latest/api/)
- [Express.js Documentation](https://expressjs.com/)
- [MongoDB Documentation](https://www.mongodb.com/docs/)
- [Mongoose Documentation](https://mongoosejs.com/docs/)
- [Google Gemini API Documentation](https://ai.google.dev/gemini-api/docs)
- [MediaPipe Face Landmarker Documentation](https://developers.google.com/mediapipe/solutions/vision/face_landmarker)

---

<p align="center">
  Made with 💗 for healthier skin and smarter skincare.
  <br/>
  <strong>GwangLab – Discover Your Glow.</strong>
</p>
