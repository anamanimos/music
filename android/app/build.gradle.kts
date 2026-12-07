plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.sevencols.music"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.sevencols.music"
        minSdk = 24
        targetSdk = 34
        versionCode = 5
        versionName = "1.1.3"
    }

    signingConfigs {
        create("release") {
            storeFile = file("sevencols-release.jks")
            storePassword = "sevencols_music_keystore"
            keyAlias = "sevencols"
            keyPassword = "sevencols_music_keystore"
        }
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.media:media:1.7.0")
}
