
const mongoose = require("mongoose");

const emailSchema = new mongoose.Schema({
  subject: {
    type: String,
    required: true
  },
  recipients: {
    type: [String],
    required: true
  },
  message: {
    type: String,
    required: true
  },
  status: {
    type: String,
    default: "Pending"
  },
  sentAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("Email", emailSchema);
