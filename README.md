# Sentinel Equipment Dashboard

The dashboard runs on Node.js 24+ and Express. It reads and writes inventory and maintenance records through the Equipment Management REST API. All data stays with the provider.

## Run

Start the management service at `http://127.0.0.1:3001`. In this folder run

```sh
npm ci
npm start
```

Open the [dashboard](http://127.0.0.1:3000/). Choose **Add equipment** to create an item. Open a row to see its history or log work. The pencil edits a record and the trash button opens a confirmation dialog. Deleting equipment also deletes all of its maintenance records.

Use the branch filter to select Army, Navy or Air Force. The summary cards show inventory-wide totals. Select a status card to filter the list or **Total equipment** to clear filters.

To demonstrate the API connection, open **Management API**, run the **Add equipment** example and return to the dashboard. The tab refreshes on focus when no dialog is open. Use **Refresh data** at any time.

## Settings

Use `API_URL` for the provider origin without `/api`. The defaults are `http://127.0.0.1:3001` for the provider, `127.0.0.1` for `HOST` and `3000` for `PORT`. This local demo has no authentication. Use fictional data only.

Run `npm test` to test the dashboard's API forwarding and failure handling. The tests supply their own temporary HTTP service.
