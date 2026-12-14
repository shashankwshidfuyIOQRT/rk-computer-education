# RK Computer Class — Full Project

## Included
- Student admission website made with HTML, CSS and browser JavaScript.
- Node.js + Express backend API.
- MongoDB database using Mongoose.
- Teacher dashboard at `/admin`.
- Teacher can add courses, set course fee and control scratch-card discount percentage (0–100%).
- After a student selects a course, a scratch card appears. The configured offer is revealed when scratched.
- One-time payment receives the configured discount. Half payment receives no discount.
- Student admission is saved to MongoDB and visible to the teacher.
- Teacher can hide/enable courses and update admission status.
- Payment is offline (cash / UPI at the institute).

## Setup on Mac / VS Code
1. Install Node.js LTS and make sure MongoDB is running, or create a MongoDB Atlas database.
2. Extract the ZIP and open the extracted `RK_Computer_Class` folder in VS Code.
3. Open VS Code Terminal and run: `npm install`
4. Copy `.env.example` to a new file named `.env`.
5. Open `.env` and set `MONGODB_URI` to your MongoDB connection string. Set a private `ADMIN_PASSWORD`.
   - Local MongoDB example: `mongodb://127.0.0.1:27017/rk_computer_class`
   - MongoDB Atlas example: `mongodb+srv://USERNAME:PASSWORD@YOUR-CLUSTER/...`
6. Start the project with: `npm start`
7. Open student website: `http://localhost:3000`
8. Open teacher dashboard: `http://localhost:3000/admin`
9. Log in using the `ADMIN_PASSWORD` from `.env`, then add courses and set each scratch-card discount.

## Important notes
- New database starts empty: add courses in the teacher dashboard before students can register.
- Do not upload or share your `.env` file. It contains your database connection and teacher password.
- The scratch card reveals the teacher's fixed percentage for that course; it is not a random lottery.
- The backend calculates the discount itself. The browser cannot choose its own discount amount.
- This is a fresh starter project. It does not automatically migrate old collections or old admissions from a previous project/database.
