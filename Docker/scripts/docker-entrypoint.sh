#!/bin/bash
set -e

# Run database migrations using runWithProvider script
echo "Checking and running database migrations..."
if [ -f "runWithProvider.js" ]; then
  node runWithProvider.js deploy
else
  echo "Warning: runWithProvider.js not found, skipping migration deploy"
fi

# Execute the application (use exec to replace PID 1 for signal handling)
echo "Starting Converso WhatsApp API..."
exec node dist/main.js
