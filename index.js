require("dotenv").config();
const express = require("express");
const app = express();
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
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
    const bookingCollection = db.collection("bookings");

    //get single property
    app.get("/api/single-property-details/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await propertyCollection.findOne(query);
      res.send(result);
    });

    // get all property data (public route)
    app.get("/api/property", async (req, res) => {
      const query = { status: "approved" };
      const result = await propertyCollection.find(query).toArray();
      res.send(result);
    });

    //get owner's All properties
    app.get("/api/property/:ownerId", async (req, res) => {
      const ownerId = req.params.ownerId;
      const query = { ownerId: ownerId };
      const result = await propertyCollection.find(query).toArray();
      res.send(result);
    });

    //post property data
    app.post("/api/property", async (req, res) => {
      const propertyData = req.body;
      const result = await propertyCollection.insertOne(propertyData);

      res.send(result);
    });

    //update property data
    app.patch("/api/property/:id", async (req, res) => {
      const id = req.params.id;
      const updatedData = req.body;

      const query = {
        _id: new ObjectId(id),
      };
      const updateDoc = {
        $set: updatedData,
      };

      const result = await propertyCollection.updateOne(query, updateDoc);
      res.send(result);
    });

    //delete property  data
    app.delete("/api/property/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await propertyCollection.deleteOne(query);
      res.send(result);
    });

    //booking related API's
    // create booking data
    app.post("/api/bookings", async (req, res) => {
      const data = req.body;
      const bookingData = {
        ...data,
        paymentStatus: "successful",
        bookingStatus: "pending",
        createAt: new Date(),
      };
      const result = await bookingCollection.insertOne(bookingData);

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
