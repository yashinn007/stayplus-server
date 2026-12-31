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
    const usersCollection = db.collection("user");
    const favoriteCollection = db.collection("favorites");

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

    //add property data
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
      // Check existing booking
      const existingBooking = await bookingCollection.findOne({
        stripeSessionId: bookingData.stripeSessionId,
      });

      // If booking already exists
      if (existingBooking) {
        return res.send({
          success: true,
          alreadyExists: true,
          insertedId: existingBooking._id,
        });
      }

      // Insert new booking
      const result = await bookingCollection.insertOne(bookingData);

      res.send({
        success: true,
        insertedId: result.insertedId,
      });
    });

    // get booking data for tenant
    app.get("/api/tenant/bookings/:tenantId", async (req, res) => {
      const tenantId = req.params.tenantId;

      const tenant = await usersCollection.findOne({
        _id: new ObjectId(tenantId),
      });

      if (!tenant) {
        return res.status(404).send({
          message: "Tenant not found",
        });
      }

      // Step 2: Find bookings using tenant email
      const query = {
        tenantEmail: tenant.email,
      };

      const bookings = await bookingCollection.find(query).toArray();

      res.send(bookings);
    });

    // Get tenant's favorite properties
    app.get("/api/tenant/favorites/:tenantId", async (req, res) => {
      try {
        const { tenantId } = req.params;

        //Get favorite properties of this tenant
        const favorites = await favoriteCollection
          .find({ tenantId: tenantId })
          .toArray();

        //Extract property IDs
        const propertyIds = favorites.map(
          (favorite) => new ObjectId(favorite.propertyId),
        );

        //Get property details using property IDs
        const properties = await propertyCollection
          .find({
            _id: { $in: propertyIds },
          })
          .toArray();

        res.send(properties);
      } catch (error) {
        res.status(500).send({
          message: "Failed to fetch favorite properties",
        });
      }
    });

    //add favourites properties
    app.post("/api/tenant/favorites", async (req, res) => {
      const data = req.body;
      const result = await favoriteCollection.insertOne(data);

      res.send(result);
    });

    //is property already exists?
    app.get(
      "/api/tenant/favorites/check/:propertyId/:tenantId",
      async (req, res) => {
        try {
          const { propertyId, tenantId } = req.params;
          const result = await favoriteCollection.findOne({
            propertyId,
            tenantId,
          });

          res.json({
            exists: Boolean(result),
            data: result,
          });
        } catch (error) {
          console.error("Error checking favorite:", error);
          res.status(500).json({ exists: false, error: "Server error" });
        }
      },
    );
    //delete favourites properties
    app.delete(
      "/api/tenant/favorites/:propertyId/:tenantId",
      async (req, res) => {
        const { propertyId, tenantId } = req.params;

        const query = {
          propertyId,
          tenantId,
        };

        const result = await favoriteCollection.deleteOne(query);
        res.send(result);
      },
    );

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
