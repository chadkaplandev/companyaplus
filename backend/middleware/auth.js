'use strict';

const jwt = require('jsonwebtoken');

// builds the login-check middleware for a given secret.
// kept in its own file so the intake tests can use the exact same checks the real server uses
function createAuth(secret) {
  const authenticate = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'Access token required' });

    jwt.verify(token, secret, (err, payload) => {
      if (err) return res.status(403).json({ message: 'Invalid or expired token' });
      req.userId = payload.id;
      req.userRole = payload.role;
      next();
    });
  };

  const requireAdmin = (req, res, next) => {
    if (req.userRole !== 'admin') return res.status(403).json({ message: 'Admin access required' });
    next();
  };

  return { authenticate, requireAdmin };
}

module.exports = { createAuth };
