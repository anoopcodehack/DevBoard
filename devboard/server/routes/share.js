const crypto = require('crypto')
const express = require('express')
const router = express.Router()
const Task = require('../models/Task')
const User = require('../models/User')
const { protect } = require('../middleware/auth')

// POST /api/share/enable — protected: generate token and save to user
router.post('/enable', protect, async (req, res) => {
  try {
    const token = crypto.randomBytes(16).toString('hex')
    await User.findByIdAndUpdate(req.user._id, { shareToken: token })
    res.json({ url: `${process.env.FRONTEND_URL}/share/${token}` })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// DELETE /api/share/disable — protected: clear token
router.delete('/disable', protect, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { shareToken: null })
    res.json({ message: 'Sharing disabled' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/share/:token — public: no auth middleware
router.get('/:token', async (req, res) => {
  const user = await User.findOne({ shareToken: req.params.token })
  if (!user) return res.status(404).json({ message: 'Not found' })

  const tasks = await Task.find({ assignee: user._id })
    .select('title status priority tags createdAt')
    .lean()

  res.json({ owner: user.name, tasks })
})

module.exports = router