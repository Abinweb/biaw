const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
require('dotenv').config();

const routes = require('./routes');
const { errorHandler } = require('./middleware/errorHandler');
const { initializeScheduledTasks } = require('./services/schedulerService');

const app = express();

// Middleware for webhook routes - use raw body parsing
app.use('/webhook', express.raw({ type: 'application/json' }));
app.use('/webhook/airtable-class', express.raw({ type: 'application/json' }));

// Only use express.json() for non-webhook routes
app.use((req, res, next) => {
  if (req.originalUrl.startsWith('/webhook')) return next();
  express.json()(req, res, next);
});

// CORS configuration
// const allowedOrigins = [
//   "https://biaw-stage-api.webflow.io",
// ];
// app.use(
//   cors({
//     origin: allowedOrigins,
//     methods: ["GET", "POST", "OPTIONS"],
//     allowedHeaders: ["Content-Type", "Authorization"],
//     credentials: true,
//   })
// );

app.use((req, res, next) => {
  console.log(`${req.method} ${req.path} - Origin: ${req.headers.origin || 'No origin'}`);
  console.log('Headers:', req.headers);
  next();
});

// const allowedOrigins = ["https://www.biaw.com", "https://biaw.com"];

// CORS configuration - Allow specific origins
const allowedOrigins = [
  "https://biaw-stage-api-test-environment.webflow.io",
  "https://biaw-stage-api.webflow.io", 
  "https://www.biaw.com", 
  "https://biaw.com",
  "http://localhost:3000",
  "http://localhost:8000"
];

const corsOptions = {
  origin: function (origin, callback) {
    console.log('CORS check - Origin:', origin);
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) {
      console.log('CORS: Allowing request with no origin');
      return callback(null, true);
    }
    
    if (allowedOrigins.indexOf(origin) !== -1) {
      console.log('CORS: Allowing origin:', origin);
      callback(null, true);
    } else {
      console.log('CORS blocked origin:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: [
    'Content-Type', 
    'Authorization', 
    'X-Requested-With', 
    'Accept', 
    'Origin',
    'Access-Control-Request-Method',
    'Access-Control-Request-Headers'
  ],
  exposedHeaders: ['Content-Length', 'X-Requested-With'],
  preflightContinue: false,
  optionsSuccessStatus: 204
};

app.use(cors(corsOptions));

// Manual OPTIONS handler for preflight requests
app.options('*', (req, res) => {
  console.log('OPTIONS request from origin:', req.headers.origin);
  const origin = req.headers.origin;
  
  if (allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.status(200).end();
  } else {
    res.status(403).end();
  }
});

// Additional CORS middleware for submit-class endpoint
app.use('/submit-class', (req, res, next) => {
  const origin = req.headers.origin;
  console.log('Submit-class request from origin:', origin);
  
  if (allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
  }
  next();
});

// Routes
app.use('/', routes);

// Error handling middleware
app.use(errorHandler);

// Initialize scheduled tasks
initializeScheduledTasks();

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

module.exports = app; 