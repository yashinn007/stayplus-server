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
    const reviewCollection = db.collection("reviews");
    // Compound Unique Index. same user can't abel to review second time.
    await reviewCollection.createIndex(
      { propertyId: 1, userId: 1 },
      { unique: true },
    );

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

    //booking related API's-----------------------------------------------------------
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

    //get booking data for owner
    app.get("/api/owner/bookings/:ownerId", async (req, res) => {
      const ownerId = req.params.ownerId;

      const owner = await usersCollection.findOne({
        _id: new ObjectId(ownerId),
      });

      if (!owner) {
        return res.status(404).send({
          message: "Owner not found",
        });
      }

      // Step 2: Find bookings using owner email
      const query = {
        ownerEmail: owner.email,
      };

      const bookings = await bookingCollection.find(query).toArray();

      res.send(bookings);
    });

    // Update booking status
    app.patch("/api/owner/bookings/:bookingId", async (req, res) => {
      try {
        const bookingId = req.params.bookingId;
        const { status } = req.body;

        const query = {
          _id: new ObjectId(bookingId),
        };

        const updateStatus = {
          $set: {
            bookingStatus: status,
          },
        };

        const result = await bookingCollection.updateOne(query, updateStatus);

        if (result.matchedCount === 0) {
          return res.status(404).send({
            message: "Booking not found",
          });
        }

        res.send(result);
      } catch (error) {
        res.status(500).send({
          message: "Failed to update booking status",
          error: error.message,
        });
      }
    });
    // Get tenant's favorite properties--------------------------------------------------------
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

    // create review---------------------------------------------------------------------------
    app.post("/api/reviews", async (req, res) => {
      try {
        const { propertyId, userId, userName, rating, comment } = req.body;

        // Validation
        if (!propertyId || !userId || !comment?.trim()) {
          return res.status(400).send({
            success: false,
            message: "Required fields are missing",
          });
        }

        if (!ObjectId.isValid(propertyId)) {
          return res.status(400).send({
            success: false,
            message: "Invalid property ID",
          });
        }

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return res.status(400).send({
            success: false,
            message: "Rating must be between 1 and 5",
          });
        }

        // Check property existence
        const property = await propertyCollection.findOne({
          _id: new ObjectId(propertyId),
        });

        if (!property) {
          return res.status(404).send({
            success: false,
            message: "Property not found",
          });
        }

        // Check duplicate review
        const existingReview = await reviewCollection.findOne({
          propertyId,
          userId,
        });

        if (existingReview) {
          return res.status(409).send({
            success: false,
            message: "You have already reviewed this property",
          });
        }

        const reviewData = {
          propertyId,
          userId,
          userName: userName || "Anonymous",
          rating,
          comment: comment.trim(),
          createdAt: new Date(),
        };

        const result = await reviewCollection.insertOne(reviewData);

        res.status(201).send({
          success: true,
          message: "Review submitted successfully",
          review: {
            ...reviewData,
            _id: result.insertedId,
          },
        });
      } catch (error) {
        if (error.code === 11000) {
          return res.status(409).send({
            success: false,
            message: "You have already reviewed this property",
          });
        }

        console.error("Create review error:", error);

        res.status(500).send({
          success: false,
          message: "Failed to submit review",
        });
      }
    });

    // get all reviews for a property
    app.get("/api/reviews/:propertyId", async (req, res) => {
      try {
        const { propertyId } = req.params;

        if (!ObjectId.isValid(propertyId)) {
          return res.status(400).send({
            success: false,
            message: "Invalid property ID",
          });
        }

        const reviews = await reviewCollection
          .find({ propertyId })
          .sort({ createdAt: -1 })
          .toArray();

        const totalReviews = reviews.length;

        const averageRating =
          totalReviews > 0
            ? reviews.reduce((sum, review) => sum + review.rating, 0) /
              totalReviews
            : 0;

        res.send({
          success: true,
          reviews,
          totalReviews,
          averageRating: Number(averageRating.toFixed(1)),
        });
      } catch (error) {
        console.error("Get reviews error:", error);

        res.status(500).send({
          success: false,
          message: "Failed to fetch reviews",
        });
      }
    });

    // delete own review
    app.delete("/api/reviews/:id", async (req, res) => {
      try {
        const { id } = req.params;
        const { userId } = req.query;

        if (!ObjectId.isValid(id)) {
          return res.status(400).send({
            success: false,
            message: "Invalid review ID",
          });
        }

        if (!userId) {
          return res.status(400).send({
            success: false,
            message: "User ID is required",
          });
        }

        const result = await reviewCollection.deleteOne({
          _id: new ObjectId(id),
          userId,
        });

        if (result.deletedCount === 0) {
          return res.status(404).send({
            success: false,
            message: "Review not found or unauthorized",
          });
        }

        res.send({
          success: true,
          message: "Review deleted successfully",
        });
      } catch (error) {
        console.error("Delete review error:", error);

        res.status(500).send({
          success: false,
          message: "Failed to delete review",
        });
      }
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
