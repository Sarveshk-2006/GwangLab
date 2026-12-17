# GwangLab Setup & Build Instructions

## 1. Backend Setup
1. `cd backend`
2. `npm install`
3. Ensure `backend/.env` is configured (see `backend/.env.example`).
4. Build and start:
   - `npm run build`
   - `npm run dev` (development) or `npm start` (production)
5. Seed curated ingredients and products (also runs automatically on server boot):
   - `npm run seed`

## 2. Mobile App Setup (Expo)
1. `cd mobile`
2. `npm install`
3. Configure `mobile/.env` (`EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:5000/api` for physical devices, or `http://10.0.2.2:5000/api` for Android Emulator).
4. Start Expo:
   - `npx expo start`
5. Native builds (Android APK/AAB or iOS):
   - Android local build: `npx expo run:android`
   - Cloud build (EAS): `eas build -p android` or `eas build -p ios` (requires macOS or EAS cloud for iOS).

## 3. Running Tests
- Backend unit tests: `cd backend && npm run build && npm test`
- Mobile skin analysis engine tests: `cd mobile && npm test`
- Mobile TypeScript check: `cd mobile && npm run typecheck`
