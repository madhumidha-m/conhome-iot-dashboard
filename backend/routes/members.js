const router = require('express').Router()
const pool = require('../db')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcrypt')

function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'No token' })
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { res.status(401).json({ error: 'Invalid token' }) }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only admin can do this' })
  }
  next()
}

router.get('/', auth, async (req, res) => {
  try {
    const ownerId = req.user.role === 'admin' ? req.user.userId : req.user.ownerUserId
    const result = await pool.query(
      'SELECT member_id, name, email, role, created_at FROM members WHERE home_owner_id=$1',
      [ownerId]
    )
    res.json(result.rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', auth, adminOnly, async (req, res) => {
  try {
    const { name, email, password, role } = req.body
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Name, email, password and role are required' })
    }
    const existing = await pool.query(
      'SELECT * FROM members WHERE email=$1 AND home_owner_id=$2',
      [email, req.user.userId]
    )
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'This email is already a member' })
    }
    const passwordHash = await bcrypt.hash(password, 10)
    const result = await pool.query(
      `INSERT INTO members (member_id, home_owner_id, name, email, password_hash, role)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5) RETURNING member_id, name, email, role`,
      [req.user.userId, name, email, passwordHash, role]
    )
    res.json(result.rows[0])
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.delete('/:id', auth, adminOnly, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM members WHERE member_id=$1 AND home_owner_id=$2',
      [req.params.id, req.user.userId]
    )
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router