#!/bin/bash
# Prepara il progetto Android. Uso: bash prepara.sh <numero build>
set -e
npm install --no-audit --no-fund
npx cap add android
cp -r res/. android/app/src/main/res/
cp java/*.java android/app/src/main/java/it/victory/newsrealtime/
mkdir -p ~/.android
cp debug.keystore ~/.android/debug.keystore
sed -i "s/versionCode 1\$/versionCode $1/" android/app/build.gradle
sed -i "s/^dependencies {/dependencies {\n    implementation 'androidx.work:work-runtime:2.9.1'/" android/app/build.gradle
sed -i 's#<uses-permission android:name="android.permission.INTERNET" />#&\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />#' android/app/src/main/AndroidManifest.xml
npx cap sync android
grep -q work-runtime android/app/build.gradle
grep -q POST_NOTIFICATIONS android/app/src/main/AndroidManifest.xml
