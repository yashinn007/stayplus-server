require("dotenv").config();
const express = require("express");
const app = express();
const cors = require("cors");
const { MongoClient, ServerApiVersion } = require("mongodb");
const port = process.env.PORT || 5000;
const URI = process.env.MONGODB_URI;

// middleware
app.use(cors());
app.use(express.json());

const client = new MongoClient(URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    await client.connect();

    const db = client.db("stayplus");
    const propertyCollection = db.collection("properties");

    // get all property data
    app.get("/api/property", async (req, res) => {
      const result = await propertyCollection.find().toArray();
      res.send(result);
    });

    //post property data
    app.post("/api/property", async (req, res) => {
      const propertyData = req.body;
      const result = await propertyCollection.insertOne(propertyData);

      if (!result) {
        return res
          .status(404)
          .json({ message: "Something wrong! Property not added." });
      }

      res.send(result);
    });

    await client.db("admin").command({ ping: 1 });
    console.log("You successfully connected to MongoDB!");
  } catch (err) {
    console.error("MongoDB connection failed:", err);
  } finally {
    // await client.close();
  }
}
run().catch(console.dir);

// end
app.get("/", (req, res) => {
  res.send("Hello, World!");
});

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
