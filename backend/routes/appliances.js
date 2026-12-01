const router = require('express').Router()
const pool = require('../db')
const jwt = require('jsonwebtoken')

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'No token' })
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch { res.status(401).json({ error: 'Invalid token' }) }
}

// Get devices for a room
router.get('/:roomId', auth, async (req, res) => {
  try {
    const ownerId = req.user.role === 'admin' ? req.user.userId : req.user.ownerUserId
    const result = await pool.query(
      'SELECT * FROM appliances WHERE room_id=$1 AND user_id=$2',
      [req.params.roomId, ownerId]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('GET devices error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Add device
router.post('/', auth, async (req, res) => {
  try {
    const { appliance_name, device_id, gpio_pin, room_id } = req.body

    // Verify room belongs to this user
    const roomCheck = await pool.query(
      'SELECT room_id FROM rooms WHERE room_id=$1 AND user_id=$2',
      [room_id, req.user.userId]
    )
    if (roomCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Room not found or access denied' })
    }

    const result = await pool.query(
      'INSERT INTO appliances (appliance_id, appliance_name, device_id, gpio_pin, room_id, power, user_id) VALUES (gen_random_uuid(), $1, $2, $3, $4, 0, $5) RETURNING *',
      [appliance_name, device_id, gpio_pin, room_id, req.user.userId]
    )
    res.json(result.rows[0])
  } catch (err) {
    console.error('POST device error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Toggle device power
router.patch('/:id/toggle', auth, async (req, res) => {
  try {
    const { power_state } = req.body

    const check = await pool.query(
      'SELECT appliance_id FROM appliances WHERE appliance_id=$1 AND user_id=$2',
      [req.params.id, req.user.userId]
    )
    if (check.rows.length === 0) {
      return res.status(403).json({ error: 'Device not found or access denied' })
    }

    await pool.query(
      'INSERT INTO appliance_status (status_id, appliance_id, power_state, updated_at) VALUES (gen_random_uuid(), $1, $2, NOW())',
      [req.params.id, power_state]
    )
    await pool.query(
      'UPDATE appliances SET power=$1 WHERE appliance_id=$2',
      [power_state ? 1 : 0, req.params.id]
    )
    res.json({ success: true })
  } catch (err) {
    console.error('TOGGLE device error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Rename device
router.patch('/:id', auth, async (req, res) => {
  try {
    const { appliance_name } = req.body

    const check = await pool.query(
      'SELECT appliance_id FROM appliances WHERE appliance_id=$1 AND user_id=$2',
      [req.params.id, req.user.userId]
    )
    if (check.rows.length === 0) {
      return res.status(403).json({ error: 'Device not found or access denied' })
    }

    const result = await pool.query(
      'UPDATE appliances SET appliance_name=$1 WHERE appliance_id=$2 RETURNING *',
      [appliance_name, req.params.id]
    )
    res.json(result.rows[0])
  } catch (err) {
    console.error('RENAME appliance error:', err)
    res.status(500).json({ error: err.message })
  }
})

// Delete device
router.delete('/:id', auth, async (req, res) => {
  try {
    const check = await pool.query(
      'SELECT appliance_id FROM appliances WHERE appliance_id=$1 AND user_id=$2',
      [req.params.id, req.user.userId]
    )
    if (check.rows.length === 0) {
      return res.status(403).json({ error: 'Device not found or access denied' })
    }
    await pool.query('DELETE FROM appliances WHERE appliance_id=$1', [req.params.id])
    res.json({ success: true })
  } catch (err) {
    console.error('DELETE appliance error:', err)
    res.status(500).json({ error: err.message })
  }
})

module.exports = router