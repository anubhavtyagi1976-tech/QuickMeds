# QuickMeds

    pip install -r requirements.txt
    export SECRET_KEY=long-random-text GEMINI_API_KEY=your-key
    python server.py   # http://localhost:5000
    flask --app server approve partner@email.com

First setup: sign up a store, approve it, then log in as the store and enter prices. Sign up and approve a delivery partner.

Admin: sign up as a customer, then run `python -m flask --app server admin you@email.com` and refresh. Approve partners from the dashboard.
