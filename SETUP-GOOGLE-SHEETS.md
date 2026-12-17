# Google Sheets backup: setup

About 10 minutes, on a computer. You do this once.

## 1. Create the sheet
1. Go to sheets.new. A blank Google Sheet opens.
2. Click "Untitled spreadsheet" at the top left and rename it **Sandbag Workouts**.

## 2. Add the script
1. In the sheet's menu, click **Extensions**, then **Apps Script**. A code editor opens in a new tab.
2. Delete everything in the editor (the few lines starting with `function myFunction`).
3. Copy the code from `apps-script/Code.gs` in this repository, or tap **Copy Apps Script code** in the app's Settings and send it to yourself.
4. Paste it into the editor.
5. Click the save icon (the floppy disk) above the code.

## 3. Publish it
1. Click the blue **Deploy** button (top right), then **New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Set:
   - Description: Sandbag backup
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Click **Deploy**.
5. Google asks you to authorize. Click **Authorize access** and pick your account.
6. You will see "Google hasn't verified this app." That is expected: it is your own script. Click **Advanced**, then **Go to Sandbag backup (unsafe)**, then **Allow**.
7. Copy the **Web app URL**. It starts with `https://script.google.com/macros/s/` and ends with `/exec`.

## 4. Connect the app
1. On your phone, open the app, then Settings (gear icon).
2. Paste the URL into **Apps Script URL** and tap **Save**.
3. Tap **Test connection**. You should see: Connected to "Sandbag Workouts".

Every workout already on the phone uploads within a minute. A sheet tab called **Workouts** appears with one row per exercise set.

## Good to know
- **"Anyone" access** is needed because the app has no Google login. The URL is long and random, so only someone who has it can add rows. Do not share it.
- **Offline workouts** wait on the phone and upload when you are back online. History shows a dot per workout: green synced, gray waiting, yellow failed and retrying.
- **Edits and deletes** in the app replace or remove the matching rows in the sheet, using the Workout ID column.
- **Do not edit or sort the Workout ID column** in the sheet. The app uses it to find rows.
- **If you change the script later**: Deploy, then Manage deployments, then the pencil icon, Version: New version, Deploy. The URL stays the same.
