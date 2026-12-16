
const express = require("express");
const router = express.Router();
const { Resend } = require("resend");
const Email = require("../models/Email");

const resend = new Resend(process.env.RESEND_API_KEY);

// Send bulk email
router.post("/send", async (req, res) => {
  try {
    const { subject, recipients, message } = req.body;

    if (!subject || !recipients?.length || !message) {
      return res.status(400).json({
        message: "Please fill all fields"
      });
    }

    // Save campaign in MongoDB
    const newEmail = new Email({
      subject,
      recipients,
      message,
      status: "Pending"
    });

    await newEmail.save();

    // Send email to recipients
    const result = await resend.emails.send({
      from: "BulkMail <onboarding@resend.dev>",
      to: recipients,
      subject: subject,
      text: message
    });

    if (result.error) {
      newEmail.status = "Failed";
      await newEmail.save();

      return res.status(400).json({
        message: result.error.message
      });
    }

    newEmail.status = "Sent";
    await newEmail.save();

    res.status(200).json({
      message: "Emails sent successfully!",
      email: newEmail
    });

  } catch (error) {
    console.error("Email Error:", error);

    res.status(500).json({
      message: "Email sending failed",
      error: error.message
    });
  }
});

// Email history
router.get("/history", async (req, res) => {
  try {
    const emails = await Email.find().sort({ sentAt: -1 });
    res.json(emails);
  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});
// Delete campaign
router.delete("/:id", async (req, res) => {
  try {
    const deletedEmail = await Email.findByIdAndDelete(req.params.id);

    if (!deletedEmail) {
      return res.status(404).json({
        message: "Campaign not found"
      });
    }

    res.json({
      message: "Campaign deleted successfully!"
    });
  } catch (error) {
    res.status(500).json({
      message: error.message
    });
  }
});

module.exports = router;
