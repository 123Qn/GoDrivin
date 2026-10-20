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
    - [Frontend Setup](#frontend-setup)
- [Explanation of Critical Files and Folders](#explanation-of-critical-files-and-folders)
    - [Backend](#backend)
    - [Frontend](#frontend)
- [Seed Users](#seed-users)
- [Other Notes](#other-notes)


## Introduction

##  Setup Instructions

### Major Requirements:
The following are the major requirements that need to be installed first:

- Python and pip
- Node.js and npm
- PostgreSQL server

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

**Inside the /backend folder, run:**

`python -m venv .venv`

**Then activate the environment with:**

`source .venv/bin/activate`

---
### Install Python and Node Dependencies

These are the commands to install all of the necessary libaries/modules/packages.

**Python**:

In the `backend/` folder, run:

`pip install -r requirements.txt`

**Node**:

In the `frontend/` folder, run:


`npm install`

**Note:** Node/npm automatically updates the package.json file after installing any new packages, but after installing any new packages with pip, you must manually run the following command:

`pip freeze > requirements.txt`

---

### Database and Backend Setup
After installing the postgres database ([Installing the Major Requirements](#installing-the-major-requirements)), you can create the database by running the `backend/scripts/create_database.sh` script. You may need to give the file executable permissions first.

**Migration Files**

Run the commands:

`python manage.py makemigrations` 

`python manage.py migrate`

to make and run the migrations files. This will create the database tables and insert some of the data, like Road Trips.

**Run the Django Server**

During development, we use the following command to run the server:
`python manage.py runserver 0.0.0.0:8000`

**Get Hotel data from the hotelbeds API**

With the Django server now running, run the script `backend/scripts/get_hotels_into_DB.sh` to get the hotel data from the API and stored into the database. This can take ~40-50 seconds to complete.

(**Note**: The `get_hotels_into_DB.sh` script uses the URL `http://127.0.0.1:8000/get-hotelbeds-hotels`)

### Frontend Setup

Always make sure the Backend Django server is running before running the frontend app. (E.g. with `python manage.py runserver 0.0.0.0:8000`)

**Using a Physical Android Device**

- Enable both Developer Options USB Debugging.
- Run the command `npm run android`

## Explanation of Critical Files and Folders
The major two folders are `backend/` and `mobileapp/`.

(more info needed?)

---

### Backend

(Names without an extension are folders)

(More details needed)


| Folder/File | Explanation |
| :--- | ---: |
| **Authenticator** | Google third-party login | 
| **Payments** | Stripe | 
| **Rezdy** | Hotel Beds **Fix This** | 
| **Scripts** | bash scripts | 


### Frontend

(Names without an extension are folders)

(More details needed)


| Folder/File | Explanation |
| :--- | ---: |
| **...** | ... | 







## Seed Users

## Other Notes



