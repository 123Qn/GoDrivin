Capstone project for Group s2602 - Go Drivin

# Backend Setup (Django)
​```
cd backend
python -m venv venv
venv\Scripts\activate
pip install django
​```
Then start the server:
python manage.py runserver

# Python/Django Dependencies
Run `pip install -r requirements.txt` to install all currently used dependencies.  
Run `pip freeze > requirements.txt` every time you install new dependencies to update the file.

# Database setup
This is what I did to get the database installed and working:
* Install Postgres on your machine. (e.g. 'sudo apt install postgresql postgresql-contrib')
* Enter the following SQL into the psql commandline tool ('sudo -u postgres psql'):
```
CREATE DATABASE dbprototype;
CREATE USER admin_user WITH PASSWORD 'admin_password';
GRANT ALL PRIVILEGES ON DATABASE dbprototype TO admin_user;
ALTER DATABASE dbprototype OWNER TO admin_user; 
\connect dbprototype --This line might be unnecessary
```
* Run `python manage.py makemigrations` and `python manage.py migrate`.

