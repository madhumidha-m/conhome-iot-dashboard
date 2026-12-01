const router = require('express').Router()
const pool = require('../db')
const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const otpGenerator = require('otp-generator')
const sendOTP = require('../utils/mail')

router.get('/test', (req, res) => {
  res.send("Auth route working");
});

// Register
router.post('/register', async (req, res) => {

  const { name, email, password } = req.body

  try {

    // Check if email already exists
    const existing = await pool.query(
      'SELECT * FROM users WHERE email=$1',
      [email]
    )

    if (existing.rows.length > 0) {
      return res.status(400).json({
        error: 'Email already registered'
      })
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12)

    // Save temporarily
    await pool.query(
      `INSERT INTO pending_users
      (email,name,password_hash)
      VALUES($1,$2,$3)
      ON CONFLICT(email)
      DO UPDATE SET
      name=EXCLUDED.name,
      password_hash=EXCLUDED.password_hash`,
      [email,name,passwordHash]
    )

    // Generate 6 digit OTP
    const otp = otpGenerator.generate(6,{
      upperCaseAlphabets:false,
      lowerCaseAlphabets:false,
      specialChars:false
    })

    // Hash OTP
    const otpHash = await bcrypt.hash(otp,10)

    // Save OTP
    await pool.query(
      `INSERT INTO otp_verifications
      (email,otp_hash,expires_at)
      VALUES($1,$2,NOW()+INTERVAL '10 minutes')
      ON CONFLICT(email)
      DO UPDATE SET
      otp_hash=EXCLUDED.otp_hash,
      verified=false,
      attempts=0,
      expires_at=NOW()+INTERVAL '10 minutes'`,
      [email,otpHash]
    )

    // Send Email
    await sendOTP(email,otp)

    res.json({
      success:true,
      message:"OTP Sent"
    })

  } catch(err){

    res.status(500).json({
      error:err.message
    })

  }

})
router.post('/verify-otp', async (req, res) => {

  const { email, otp } = req.body

  try {

    // Get OTP record
    const otpResult = await pool.query(
      'SELECT * FROM otp_verifications WHERE email=$1',
      [email]
    )

    if (otpResult.rows.length === 0) {
      return res.status(400).json({
        error: 'OTP not found'
      })
    }

    const otpData = otpResult.rows[0]

    // Check expiry
    if (new Date() > new Date(otpData.expires_at)) {
      return res.status(400).json({
        error: 'OTP Expired'
      })
    }

    // Compare OTP
    const validOTP = await bcrypt.compare(
      otp,
      otpData.otp_hash
    )
    if (!validOTP) {

  // Increase wrong OTP attempts
  await pool.query(
    `UPDATE otp_verifications
     SET attempts = attempts + 1
     WHERE email = $1`,
    [email]
  )

  // Get updated attempt count
  const result = await pool.query(
    `SELECT attempts
     FROM otp_verifications
     WHERE email = $1`,
    [email]
  )

  const attempts = result.rows[0].attempts

  // Maximum 5 attempts
  if (attempts >= 5) {

  // Generate new OTP
  const newOTP = otpGenerator.generate(6, {
    upperCaseAlphabets: false,
    lowerCaseAlphabets: false,
    specialChars: false
  })

  // Hash OTP
  const otpHash = await bcrypt.hash(newOTP, 10)

  // Save new OTP and reset attempts
  await pool.query(
    `UPDATE otp_verifications
     SET otp_hash=$1,
         attempts=0,
         expires_at=NOW()+INTERVAL '10 minutes'
     WHERE email=$2`,
    [otpHash, email]
  )

  // Send new OTP
  await sendOTP(email, newOTP)

  return res.status(400).json({
    error: "Too many incorrect attempts. A new OTP has been sent to your email.",
    reset: true
  })

}

  return res.status(400).json({
    error: `Invalid OTP. ${5 - attempts} attempt(s) remaining.`
  })

}


    // Read pending user
    const pending = await pool.query(
      'SELECT * FROM pending_users WHERE email=$1',
      [email]
    )

    if (pending.rows.length === 0) {
      return res.status(400).json({
        error: 'Pending user not found'
      })
    }

    const short = require('short-uuid')
    const userId = short.generate()

    // Insert into users
    const user = pending.rows[0]

    await pool.query(
      `INSERT INTO users
      (user_id,name,email,password_hash,created_at)
      VALUES($1,$2,$3,$4,NOW())`,
      [
        userId,
        user.name,
        user.email,
        user.password_hash
      ]
    )

    // Cleanup
    await pool.query(
      'DELETE FROM pending_users WHERE email=$1',
      [email]
    )
    

    await pool.query(
      'DELETE FROM otp_verifications WHERE email=$1',
      [email]
    )
    // Generate login token
const token = jwt.sign(
  { userId: userId },
  process.env.JWT_SECRET,
  { expiresIn: '7d' }
)

 res.json({
  success: true,
  token,
  userId,
  name: user.name,
  email: user.email
})

  }
  catch(err){

    res.status(500).json({
      error:err.message
    })

  }

})
// Resend OTP
router.post('/resend-otp', async (req, res) => {

  const { email } = req.body

  try {

    // Check pending user
    const pending = await pool.query(
      'SELECT * FROM pending_users WHERE email=$1',
      [email]
    )

    if (pending.rows.length === 0) {
      return res.status(400).json({
        error: 'User not found'
      })
    }

    // Generate new OTP
    const otp = otpGenerator.generate(6, {
      upperCaseAlphabets: false,
      lowerCaseAlphabets: false,
      specialChars: false
    })

    // Hash OTP
    const otpHash = await bcrypt.hash(otp, 10)

    // Update OTP
    await pool.query(
      `UPDATE otp_verifications
       SET otp_hash=$1,
           verified=false,
           attempts=0,
           expires_at=NOW()+INTERVAL '10 minutes'
       WHERE email=$2`,
      [otpHash, email]
    )

    // Send new OTP email
    await sendOTP(email, otp)

    res.json({
      success: true,
      message: 'OTP Sent Again'
    })

  } catch (err) {

    res.status(500).json({
      error: err.message
    })

  }

})
// Forgot Password
console.log("Forgot Password route loaded")
router.post('/forgot-password', async (req, res) => {

  const { email } = req.body

  try {

    // Check whether the email exists
    const user = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    )

    if (user.rows.length === 0) {
      return res.status(400).json({
        error: 'No account found with this email.'
      })
    }

    // Generate OTP
    const otp = otpGenerator.generate(6, {
      upperCaseAlphabets: false,
      lowerCaseAlphabets: false,
      specialChars: false
    })

    // Hash OTP
    const otpHash = await bcrypt.hash(otp, 10)

    // Save in password_resets table
    await pool.query(
      `INSERT INTO password_resets
      (email, otp_hash, expires_at)
      VALUES ($1, $2, NOW() + INTERVAL '10 minutes')
      ON CONFLICT(email)
      DO UPDATE SET
        otp_hash = EXCLUDED.otp_hash,
        attempts = 0,
        expires_at = NOW() + INTERVAL '10 minutes'`,
      [email, otpHash]
    )

    // Send email
    await sendOTP(email, otp)

    res.json({
      success: true,
      message: 'Reset OTP sent successfully.'
    })

  } catch (err) {

    res.status(500).json({
      error: err.message
    })

  }

})
// Verify Reset OTP
router.post('/verify-reset-otp', async (req, res) => {

  const { email, otp } = req.body

  try {

    const result = await pool.query(
      'SELECT * FROM password_resets WHERE email=$1',
      [email]
    )

    if (result.rows.length === 0) {
      return res.status(400).json({
        error: 'OTP not found'
      })
    }

    const reset = result.rows[0]

    // OTP Expired
    if (new Date() > new Date(reset.expires_at)) {
      return res.status(400).json({
        error: 'OTP Expired'
      })
    }

    // Compare OTP
    const validOTP = await bcrypt.compare(
      otp,
      reset.otp_hash
    )

    if (!validOTP) {

      await pool.query(
        `UPDATE password_resets
         SET attempts = attempts + 1
         WHERE email = $1`,
        [email]
      )

      const updated = await pool.query(
        `SELECT attempts
         FROM password_resets
         WHERE email = $1`,
        [email]
      )

      const attempts = updated.rows[0].attempts

      if (attempts >= 5) {

        return res.status(400).json({
          error: 'Too many incorrect attempts.'
        })

      }

      return res.status(400).json({
        error: `Invalid OTP. ${5 - attempts} attempt(s) remaining.`
      })

    }

    res.json({
      success: true
    })

  } catch (err) {

    res.status(500).json({
      error: err.message
    })

  }

})// Reset Password
router.post('/reset-password', async (req, res) => {

  const { email, password } = req.body

  try {

    const passwordHash = await bcrypt.hash(password, 12)

    const result = await pool.query(
      `UPDATE users
       SET password_hash = $1
       WHERE email = $2`,
      [passwordHash, email]
    )

    if (result.rowCount === 0) {
      return res.status(400).json({
        error: 'User not found'
      })
    }

    await pool.query(
      'DELETE FROM password_resets WHERE email = $1',
      [email]
    )

    res.json({
      success: true,
      message: 'Password updated successfully'
    })

  } catch (err) {

    res.status(500).json({
      error: err.message
    })

  }

})

// Login

router.post('/login', async (req, res) => {
  const { email, password } = req.body
  try {

    // First check users table (Admin login)
    const result = await pool.query('SELECT * FROM users WHERE email=$1', [email])

    if (result.rows.length > 0) {
      const user = result.rows[0]
      const match = await bcrypt.compare(password, user.password_hash)
      if (!match) return res.status(401).json({ error: 'Wrong password' })

      const token = jwt.sign(
        { userId: user.user_id, role: 'admin', ownerUserId: user.user_id },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      )
      return res.json({
        token,
        name: user.name,
        userId: user.user_id,
        role: 'admin'
      })
    }

    // Not in users table — check members table
    const memberResult = await pool.query(
      'SELECT * FROM members WHERE email=$1',
      [email]
    )

    if (memberResult.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' })
    }

    const member = memberResult.rows[0]

    if (!member.password_hash) {
      return res.status(401).json({ error: 'Account not set up. Contact your home admin.' })
    }

    const match = await bcrypt.compare(password, member.password_hash)
    if (!match) return res.status(401).json({ error: 'Wrong password' })

    const token = jwt.sign(
      {
        userId: member.member_id,
        role: member.role,
        ownerUserId: member.home_owner_id
      },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    return res.json({
      token,
      name: member.name,
      userId: member.member_id,
      role: member.role
    })

  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router