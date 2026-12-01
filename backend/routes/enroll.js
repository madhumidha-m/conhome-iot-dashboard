const router = require('express').Router()
const enrollPool = require('../db_enroll')
const registerPool = require('../db_register')
const jwt = require('jsonwebtoken')

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'No token' })
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { res.status(401).json({ error: 'Invalid token' }) }
}

// Enroll an ESP32 device (must exist in the device registry)
router.post('/', auth, async (req, res) => {
  const { device_id } = req.body
  if (!device_id) return res.status(400).json({ error: 'device_id is required' })
  const cleanDeviceId = String(device_id).trim()

  try {
    // 1. The device must exist in the registry
    const regCheck = await registerPool.query(
      'SELECT * FROM register_table WHERE device_id=$1',
      [cleanDeviceId]
    )
    if (regCheck.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid device' })
    }

    // 2. Check whether it is already enrolled
    const existing = await enrollPool.query(
      'SELECT * FROM enroll_table WHERE device_id=$1',
      [cleanDeviceId]
    )
    if (existing.rows.length > 0) {
      const sameUser =
        String(existing.rows[0].user_id).trim() === String(req.user.userId).trim()
      if (sameUser) {
        return res.json({ success: true, message: 'Device already enrolled by you' })
      }
      return res.status(400).json({ error: 'Device already enrolled by another user' })
    }

    // 3. New enrollment
    const enroll = await enrollPool.query(
      'INSERT INTO enroll_table (device_id, user_id) VALUES ($1, $2) RETURNING *',
      [cleanDeviceId, req.user.userId]
    )

    // 4. Mark as enrolled in the registry
    await registerPool.query(
      'UPDATE register_table SET is_enrolled=true WHERE device_id=$1',
      [cleanDeviceId]
    )

    res.json({ success: true, enroll: enroll.rows[0] })
  } catch (err) {
    console.error('ENROLL ERROR:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// Get all enrollments for the current user
router.get('/', auth, async (req, res) => {
  try {
    const result = await enrollPool.query(
      'SELECT * FROM enroll_table WHERE user_id=$1',
      [req.user.userId]
    )
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
