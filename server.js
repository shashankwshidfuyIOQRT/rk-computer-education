require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "change_this_teacher_password";

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const courseSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  fee: { type: Number, required: true, min: 0 },
  discountPercent: { type: Number, default: 0, min: 0, max: 100 },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const admissionSchema = new mongoose.Schema({
  studentName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  address: { type: String, required: true, trim: true },
  courseId: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
  courseName: { type: String, required: true },
  courseFee: { type: Number, required: true },
  paymentPlan: { type: String, enum: ["full", "half"], required: true },
  discountPercent: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  finalFee: { type: Number, required: true },
  payNow: { type: Number, required: true },
  remaining: { type: Number, required: true },
  status: { type: String, default: "Pending review" }
}, { timestamps: true });

const Course = mongoose.model("Course", courseSchema);
const Admission = mongoose.model("Admission", admissionSchema);

function teacherOnly(req, res, next) {
  if (req.headers["x-teacher-password"] !== ADMIN_PASSWORD) {
    return res.status(401).json({ message: "Teacher password incorrect." });
  }
  next();
}

app.get("/api/health", (req, res) => {
  res.json({ server: "ok", database: mongoose.connection.readyState === 1 ? "connected" : "disconnected" });
});

app.get("/api/courses", async (req, res) => {
  try {
    const courses = await Course.find({ active: true }).sort({ createdAt: 1 }).lean();
    res.json(courses);
  } catch (e) {
    console.error("Load courses:", e);
    res.status(500).json({ message: "Courses could not be loaded." });
  }
});

app.post("/api/admissions", async (req, res) => {
  try {
    const { studentName, phone, address, courseId, paymentPlan, scratchRevealed } = req.body;
    if (![studentName, phone, address, courseId].every(v => String(v || "").trim()) ||
        !["full", "half"].includes(paymentPlan)) {
      return res.status(400).json({ message: "Please fill all required fields." });
    }
    if (!/^[0-9+\-\s]{10,15}$/.test(String(phone).trim())) {
      return res.status(400).json({ message: "Please enter a valid phone number." });
    }
    if (!mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({ message: "Please select a valid course." });
    }
    if (scratchRevealed !== true) {
      return res.status(400).json({ message: "Please scratch the card and reveal your offer first." });
    }

    const course = await Course.findOne({ _id: courseId, active: true });
    if (!course) return res.status(404).json({ message: "Selected course is not available." });

    // Server calculates the discount; half payment always receives zero discount.
    const discountPercent = paymentPlan === "full" ? course.discountPercent : 0;
    const discountAmount = Math.round(course.fee * discountPercent) / 100;
    const finalFee = paymentPlan === "full" ? course.fee - discountAmount : course.fee;
    const payNow = paymentPlan === "full" ? finalFee : Math.ceil(course.fee / 2);
    const remaining = Math.max(0, course.fee - discountAmount - payNow);

    const admission = await Admission.create({
      studentName: String(studentName).trim(),
      phone: String(phone).trim(),
      address: String(address).trim(),
      courseId: course._id,
      courseName: course.name,
      courseFee: course.fee,
      paymentPlan,
      discountPercent,
      discountAmount,
      finalFee: course.fee - discountAmount,
      payNow,
      remaining
    });
    res.status(201).json({
      message: "Admission request submitted successfully. Teacher will review it.",
      admissionId: admission._id,
      summary: { courseName: course.name, courseFee: course.fee, discountPercent, discountAmount, finalFee: course.fee - discountAmount, payNow, remaining }
    });
  } catch (e) {
    console.error("Save admission:", e);
    res.status(500).json({ message: "Admission could not be saved. Check the server terminal." });
  }
});

app.get("/api/admin/courses", teacherOnly, async (req, res) => {
  try { res.json(await Course.find().sort({ createdAt: 1 }).lean()); }
  catch (e) { console.error(e); res.status(500).json({ message: "Could not load courses." }); }
});

app.post("/api/admin/courses", teacherOnly, async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const fee = Number(req.body.fee);
    const discountPercent = Number(req.body.discountPercent);
    if (!name || !Number.isFinite(fee) || fee < 0 ||
        !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
      return res.status(400).json({ message: "Enter valid course name, fee and discount (0–100%)." });
    }
    const course = await Course.create({ name, fee, discountPercent });
    res.status(201).json(course);
  } catch (e) { console.error(e); res.status(500).json({ message: "Could not add course." }); }
});

app.put("/api/admin/courses/:id", teacherOnly, async (req, res) => {
  try {
    const update = {};
    if (req.body.name !== undefined) update.name = String(req.body.name).trim();
    if (req.body.fee !== undefined) update.fee = Number(req.body.fee);
    if (req.body.discountPercent !== undefined) update.discountPercent = Number(req.body.discountPercent);
    if (req.body.active !== undefined) update.active = Boolean(req.body.active);
    if (update.fee !== undefined && (!Number.isFinite(update.fee) || update.fee < 0))
      return res.status(400).json({ message: "Invalid course fee." });
    if (update.discountPercent !== undefined &&
        (!Number.isFinite(update.discountPercent) || update.discountPercent < 0 || update.discountPercent > 100))
      return res.status(400).json({ message: "Discount must be between 0 and 100." });
    const course = await Course.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!course) return res.status(404).json({ message: "Course not found." });
    res.json(course);
  } catch (e) { console.error(e); res.status(500).json({ message: "Could not update course." }); }
});

app.get("/api/admin/admissions", teacherOnly, async (req, res) => {
  try { res.json(await Admission.find().sort({ createdAt: -1 }).limit(300).lean()); }
  catch (e) { console.error(e); res.status(500).json({ message: "Could not load admissions." }); }
});

app.patch("/api/admin/admissions/:id", teacherOnly, async (req, res) => {
  try {
    if (!["Pending review", "Approved", "Rejected"].includes(req.body.status))
      return res.status(400).json({ message: "Invalid admission status." });
    const admission = await Admission.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!admission) return res.status(404).json({ message: "Admission not found." });
    res.json(admission);
  } catch (e) { console.error(e); res.status(500).json({ message: "Could not update status." }); }
});

app.get("/admin", (req, res) => res.sendFile(path.join(__dirname, "public", "admin.html")));

async function start() {
  try {
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI missing. Create .env from .env.example.");
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("✅ MongoDB connected");
    app.listen(PORT, () => console.log(`✅ RK Computer Class: http://localhost:${PORT}`));
  } catch (e) {
    console.error("❌ Startup error:", e.message);
    process.exit(1);
  }
}
start();
