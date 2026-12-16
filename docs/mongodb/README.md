# MongoDB Installation and SmartLedger Setup

SmartLedger stores its application data in MongoDB. Financial operations use MongoDB transactions, so the database must be running as a **replica set**. A one-node replica set is suitable for local development; it does not provide production high availability. For production, use a secured, backed-up replica set or MongoDB Atlas.

## Option 1: Install MongoDB Community Server on Windows

1. Download and install MongoDB Community Server using the [official Windows installation guide](https://www.mongodb.com/docs/manual/administration/install-community-windows/).
2. In the installer, choose to install MongoDB as a Windows service. MongoDB Compass is optional.
3. Install MongoDB Shell (`mongosh`) if it is not available in your terminal. The official [mongosh installation guide](https://www.mongodb.com/docs/mongodb-shell/install/) has the current installer steps.
4. Open PowerShell **as Administrator** and confirm the service is present:

   ```powershell
   Get-Service MongoDB
   ```

5. Stop the service before changing its configuration:

   ```powershell
   Stop-Service MongoDB
   ```

6. Open the service's `mongod.cfg` file as Administrator. It is commonly under `C:\Program Files\MongoDB\Server\<version>\bin\mongod.cfg`; check the service's `PathName` if your installation uses another location. Add this top-level YAML block, preserving any existing settings and indentation:

   ```yaml
   replication:
     replSetName: rs0
   ```

7. Start MongoDB again:

   ```powershell
   Start-Service MongoDB
   ```

8. Connect to the local server and initialize the one-node replica set once:

   ```powershell
   mongosh "mongodb://127.0.0.1:27017"
   ```

   At the `mongosh` prompt, run:

   ```javascript
   rs.initiate({
     _id: "rs0",
     members: [{ _id: 0, host: "127.0.0.1:27017" }]
   })
   ```

   Wait a few seconds, then verify the replica set became primary:

   ```javascript
   rs.status().ok
   db.hello().setName
   ```

   The first command should return `1`; the second should return `rs0`. If you already initialized this replica set, do not run `rs.initiate()` again.

## Option 2: MongoDB Atlas

1. Create an Atlas cluster using the [MongoDB Atlas getting-started guide](https://www.mongodb.com/docs/atlas/getting-started/).
2. Create a database user and allow your development machine's current IP address in the project's network access settings. Avoid allowing `0.0.0.0/0` for a production deployment.
3. Copy the application's connection string from Atlas. Atlas deployments support transactions through their replica-set deployment.
4. Replace the username, password, and database name placeholders. URL-encode special characters in the username or password before putting them in a URI.

Keep the Atlas URI in your local `.env` only. Never commit credentials or paste a real connection URI into source code, issue reports, or logs.

## Configure SmartLedger

From the repository root, copy the example environment file if you have not already:

```powershell
Copy-Item .env.example .env
```

For a local Windows replica set, use:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/smartledger?replicaSet=rs0
```

For Atlas, set `MONGODB_URI` to the Atlas-provided `mongodb+srv://...` URI, with the database name configured in the path. Keep the other required `.env` settings as described in the main [SmartLedger README](../../README.md#configuration-fails-closed).

Start the backend from the repository root:

```powershell
npm start
```

The server connects to MongoDB before it begins accepting HTTP requests. If startup reports a MongoDB connection failure, confirm the service is running, the URI has a database name, and the replica-set name in the URI matches the server configuration.

## Troubleshooting

### `MongoServerError: This deployment does not support transactions`

The server is running as a standalone instance. Configure and initialize the `rs0` replica set using the Windows steps above, or use Atlas, then restart the backend.

### Replica-set member has a different hostname

MongoDB clients discover the host advertised by the replica set. Use the same hostname in the `rs.initiate()` member configuration and the application URI. For this guide both use `127.0.0.1`.

### Connection refused or server-selection timeout

Check `Get-Service MongoDB`, verify the configured port, and ensure `MONGODB_URI` points at the running server. Do not expose a development MongoDB port to the public internet.

### Need to reset a disposable local replica set

Only reset a local database if you intend to delete its data. Stop MongoDB, back up anything you need, and follow MongoDB's [replica-set documentation](https://www.mongodb.com/docs/manual/administration/replica-set-deployment/) for reconfiguration. Do not use reset commands against a shared, staging, or production database.
