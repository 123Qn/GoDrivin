# Capstone project for Group s2602 - Go Drivin
### (This readme is not complete yet)


## Table  of Contents
- [Introduction](#introduction)
- [Setup Instructions](#setup-instructions)
    - [Major Requirements](#major-requirements)
    - [Installing the Major Requirements](#installing-the-major-requirements)
    - [Create and Run a Python Virtual Environment](#create-and-run-a-python-virtual-environment)
    - [Install Python and Node Dependencies](#install-python-and-node-dependencies)
    - [Database and Backend Setup](#database-and-backend-setup)
    - [Regular Hotel Updates](#regular-hotel-updates)
    - [Frontend Setup](#frontend-setup)
- [Explanation of Critical Files and Folders](#explanation-of-critical-files-and-folders)
    - [Backend](#backend)
    - [Frontend](#frontend)
    - [env Files and API Keys](#env-files-and-api-keys)
- [Full Dependency Lists](#full-dependency-lists)
- [Other Notes](#other-notes)
- [Navigation and Interactive Map Features](#navigation-and-interactive-map-features)
    - [1\. Turn\-by\-Turn Navigation](#1-turn-by-turn-navigation)
    - [2\. Custom Hotel and Activity Markers](#2-custom-hotel-and-activity-markers)
    - [3\. Hotel and Activity Visibility Controls](#3-hotel-and-activity-visibility-controls)
    - [4\. GPS Proximity Filtering](#4-gps-proximity-filtering)
    - [5\. Native Android Marker Setup](#5-native-android-marker-setup)


## Introduction

##  Setup Instructions

### Major Requirements:
The following are the major requirements that need to be installed first:

- Python and pip
- Node.js and npm
- PostgreSQL server

For a full list of all the dependencies and their versions, see the [Full Dependency Lists](#full-dependency-lists) section.

---

### Installing the Major Requirements 

These installation instructions are for Linux (Ubuntu/Debian). Python is assumed to be already installed, as it usually is on most Linux distributions.

**Pip**:

`sudo apt install python3-pip` 

**Node.js and npm**:

`sudo apt install nodejs npm`

**PostgreSQL server**:

`sudo apt install postgresql postgresql-contrib`

---
### Create and Run a Python Virtual Environment

We used a Python virtual environment during development. If the `venv` module is not already installed, it can be installed with:

`sudo apt install python3-venv`

Then inside the /backend folder, run:

`python -m venv .venv`

Then activate the environment with:

`source .venv/bin/activate`

---
### Install Python and Node Dependencies

These are the commands to install all of the necessary libaries/modules/packages.

**Python**:

In the `backend/` folder, run:

`pip install -r requirements.txt`

**Node**:

In the `mobileapp/` folder, run:


`npm install`

**Note:** Node/npm automatically updates the package.json file after installing any new packages, but after installing any new packages with pip, you must manually run the following command:

`pip freeze > requirements.txt`

---

### Database and Backend Setup
After installing the postgres database ([Installing the Major Requirements](#installing-the-major-requirements)), you can create the database by running the `backend/scripts/create_database.sh` script. You may need to give the file executable permissions first.

(**Note:** `create_database.sh` and `reset_database.sh` will name the database "dbprototype", so edit these files if you want to use a different database name.)



---
**Migration Files**

Run the commands:

`python manage.py makemigrations` 

`python manage.py migrate`

to make and run the migrations files. This will create the database tables and insert some of the data, like Road Trips and their point of interests.

**Run the Django Server**

During development, we use the following command to run the server:
`python manage.py runserver 0.0.0.0:8000`

**Get Hotel data from the hotelbeds API**

With the Django server now running, run the script `backend/scripts/get_hotels_into_DB.sh` to get the hotel data from the API and stored into the database. This can take ~40-50 seconds to complete.

(**Note**: The `get_hotels_into_DB.sh` script uses the URL `http://127.0.0.1:8000/get-hotelbeds-hotels`)

---
### Regular Hotel Updates

These are the instructions on seting up the trigger to download new hotels every 24 hours (at 3am local time)


From the terminal of the server run:

`crontab -e`

and add the line:

`0 3 * * * ./backend/scripts/get_hotels_into_DB.sh >> ./backend/hotelbeds-import.log 2>&1`

(**Note:** You may need to change the file paths depending on where you run the command.)

---
### Frontend Setup

Always make sure the Backend Django server is running **before** running the frontend app. (E.g. with `python manage.py runserver 0.0.0.0:8000`)

---
**Using a Physical Android Device**

- Enable both Developer Options and USB Debugging on the android device.
- Run the command `npm run android`

---
## Explanation of Critical Files and Folders
The major two folders are `backend/` and `mobileapp/`.


### Backend

The most important files and folders within the backend/ folder:


| Folder/File | Explanation |
| :--- | :--- |
| **authenticator/** | Google third-party login. | 
| **backend/urls.py** | Contains most of the URL routes (mapping URLs to python functions). | 
| **payments/** | Stripe integration. | 
| **rezdy/*** | Hotel Beds integration.* | 
| **rezdy/views.py** | Contains by of the functions that urls.py maps to. In an attempt to reduce the file length, some functions from this file have been moved into separate files within the `rezdy/` folder. | 
| **scripts/create_database.sh** | Create the DB for the first time. | 
| **scripts/get_hotels_into_DB.sh** | Call the hotelbeds API and store the hotel data that it returns into the DB. |
| **scripts/reset_database.sh** | Delete the database and re-create it. Can be useful when working on different branches with significant DB changes. | 


\* Note: This folder is named "Rezdy" because we were originally using Rezdy when we began developing, before later switching to Hotelbeds. Most of the files in this folder are for Hotelbeds functionality.

### Frontend

The most mportant files and folders within the mobileapp/ folder:


| Folder/File | Explanation |
| :--- | :--- |
| **app/** | Contains the `.tsx` files for the React Native screens. | 
| **app/(tabs)/index.tsx** | The GoDrivin home screen that shows after the login page. | 
| **app/(tabs)/map.tsx** | The overview map that shows the point of interest pins and the polyline between them. |
| **app/navigationMap.tsx** | The screen with the turn-by-turn navigation | 
| **assets/** | Contains (among other assets) the `.png` images for creating the custom markers for the navigation map. | 

### env Files and API keys
Our `backend/.env` and `mobileapp/.env` contain API keys and server IP addresses used for testing. 

These API keys need to be replaced by Go Drivin's own API keys.

**These `.env` files must be added to `.gitignore` for security reasons, so that they aren't automatically uploaded to gitlab/github.**


## Full Dependency Lists
Requirements.txt (Python)


package.json (Node)


## Navigation and Interactive Map Features

### Overview

The GoDrivin mobile application uses the Google Maps Navigation SDK to provide turn\-by\-turn navigation for selected adventure routes\. Additional functionality has been implemented to display nearby hotels and activities, allowing users to discover accommodation and points of interest while travelling\.

The navigation system supports custom map markers, adjustable proximity filtering, marker visibility controls, and both real and simulated GPS locations\.

### 1\. Turn\-by\-Turn Navigation

The navigation feature is implemented using the Google Maps Navigation SDK within the React Native application\.

Key functionality includes:

- **Route generation:** Selected adventure locations are passed to the navigation system as an ordered list of destinations\.
- **Multiple destinations:** Intermediate locations are included as stopovers, allowing navigation through the complete adventure route\.
- **Route preview:** The application retrieves route coordinates from the backend and displays a polyline connecting the selected locations\.
- **Real\-time navigation:** The SDK provides turn\-by\-turn guidance using the device’s GPS location\.
- **GPS simulation:** Developers can simulate movement along a route without physically travelling\.
- **Navigation controls:** Simulation can be started, paused, resumed or stopped\.
- **Interactive locations:** Selecting a hotel marker during navigation opens its details page, with navigation guidance resumed when the user returns\.

The navigation implementation separates route management from hotel and activity marker management, allowing nearby locations to update without rebuilding the entire route\.

**Key files:**

- `app/navigationMap.tsx`
- `app/(tabs)/map.tsx`
- `services/navigationRoute.ts`
- `services/navigationAdvance.ts`
- `services/navigationCleanup.ts`

### 2\. Custom Hotel and Activity Markers

Custom markers were developed to improve the visibility and usability of accommodation and activity locations during navigation\.

The implementation uses a native Android bitmap\-rendering extension to the Google Maps Navigation SDK, allowing compact markers to be displayed instead of the default map pins\.

**Hotel markers:**

- Display a compact price indicator using the `$` symbol\.
- Display the hotel’s name and additional information when selected\.
- Change appearance when a successful booking is recorded\.
- Allow users to open the corresponding hotel details page\.
- Support prices retrieved through the backend, including indicative database prices when live availability is unavailable\.

**Activity markers:**

- Display activity locations retrieved from the project database\.
- Include the activity name and available pricing information\.
- Open an activity information page when selected\.
- Operate as an information\-only feature within the proof of concept\.

Marker updates are managed independently of route rendering\. The application adds, removes or replaces individual markers when their visibility, price or booking status changes\.

If custom marker rendering fails, the application attempts to display a default SDK marker to preserve basic map interaction\.

**Key files:**

- `services/tourMarkers.ts`
- `services/hotelMarkers.ts`
- `services/hotelMarkerFormat.ts`
- `hooks/useHotelMarkers.ts`
- `scripts/patch-navigation-sdk-price-pins.js`
- `plugins/withDynamicHotelPricePins.js`

### 3\. Hotel and Activity Visibility Controls

Users can choose whether hotels and activities are displayed on the map\.

The map interface provides separate ON/OFF controls for:

- **Hotels:** Show or hide nearby accommodation markers\.
- **Activities:** Show or hide nearby activity markers\.

Disabling a category removes its markers from the displayed map without modifying the selected navigation route\.

These settings are passed from the route preview screen to the turn\-by\-turn navigation screen, allowing the selected marker visibility preferences to remain consistent when navigation begins\.

This functionality helps reduce visual clutter, particularly when navigating through areas containing multiple hotels and activities\.

**Key files:**

- `app/(tabs)/map.tsx`
- `app/navigationMap.tsx`
- `hooks/useHotelMarkers.ts`

### 4\. GPS Proximity Filtering

GPS\-based proximity filtering limits the hotel and activity markers displayed according to their distance from the user’s current location\.

The application supports four selectable distance ranges:

|Radius|Description                                          |
|------|-----------------------------------------------------|
|1 km  |Display locations immediately nearby                 |
|5 km  |Display locations within the default proximity range |
|10 km |Display locations across a wider surrounding area    |
|25 km |Display locations within the maximum selectable range|

The default proximity radius is **5 km**\.

Distances are calculated using the geographic coordinates of the device or simulated GPS position and the stored coordinates of each hotel or activity\.

As the user’s GPS location changes, the application recalculates which locations fall within the selected radius\.

Proximity filtering is performed locally against the locations already retrieved from the backend, avoiding unnecessary API requests whenever the user’s position changes or a different radius is selected\.

The selected proximity range is carried into the navigation screen\.

**Key files:**

- `services/hotelGeo.ts`
- `app/(tabs)/map.tsx`
- `app/navigationMap.tsx`

### 5\. Native Android Marker Setup

The custom marker implementation requires a modification to the installed Google Maps React Native Navigation SDK\.

After installing the project’s dependencies, the native marker patch can be applied using:

```bash
node scripts/patch-navigation-sdk-price-pins.js
```

The patch modifies the Android SDK code within `node_modules` to support dynamically generated hotel and activity marker bitmaps\.

The project also includes a verification script:

```bash
node scripts/verify-native-marker-patch.js
```

Once the patch has been applied, rebuild the Android application:

```bash
npm run android
```

**Important:** Changes to native Android code require rebuilding the application\. Restarting the Expo development server alone will not apply native changes\.

Because `node_modules` is not tracked by Git, the patch may need to be reapplied after dependencies are reinstalled\. The project’s `postinstall` script is also configured to apply the marker patch automatically during a normal npm installation\.


## Other Notes