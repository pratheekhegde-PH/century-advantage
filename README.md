# Century Advantage: channel partner lead registration

A branded page where empanelled channel partners register clients. It runs free on Google Apps Script and saves to a Google Sheet.

- `apps-script/Code.gs` and `apps-script/Index.html`: the two files to paste into Google.
- `preview/preview.html`: the same page on dummy data. Open it in a browser to try it.
- `tools/`: rebuilds the preview after a change (`node tools/build-preview.js`).

Never put client or partner details in this repository. They belong only in the Google Sheet.

## Set up (once)

1. In Google Drive, open the Channel Partner folder and create a blank Google Sheet named `Century Advantage - Channel Partner Register`. Use the Google account that should send the confirmation emails.
2. In the sheet, click **Extensions > Apps Script**.
3. Delete what is in `Code.gs` and paste in `apps-script/Code.gs`.
4. Click **+ > HTML**, name it `Index`, and paste in `apps-script/Index.html`. Click **Save**.
5. Reload the sheet. In the new **Century Advantage** menu, run **1. Set up this sheet** and allow access when Google asks. Then run **2. Add dummy data for testing**.
6. Back in Apps Script, click **Deploy > New deployment > Web app**. Set *Execute as* to **Me** and *Who has access* to **Anyone**. Click **Deploy** and copy the link.
7. Open the link and register a test client with firm `Dummy Realty Partners` and mobile `9000000001`. Check the **Leads** and **Email Log** tabs.

## Go live

1. Delete the dummy rows from Firms, Contacts, Leads and Email Log.
2. Add your firms (Status `Active`) and one row per person in Contacts.
3. Check the Projects tab: the Type (Apartment, Villa, Plot or Any) decides which configurations partners see. Fill in the Settings tab.
4. When you are happy with the emails in Email Log, change **Email Mode** from `PREVIEW` to `LIVE`.

Keep the sheet shared only with your team.

## If something fails

- **"Anyone" is missing in step 6:** your company's Google admin has blocked public pages. Ask them to allow it, or use another approved account.
- **A partner cannot continue:** check that the firm is `Active`, the firm name matches in Firms and Contacts, and the mobile number is correct.
- **No email arrives:** look at the Result column in Email Log.
- **A code change does not show:** use **Deploy > Manage deployments > Edit > New version**.
