const dotenv = require('dotenv');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Load environment variables
dotenv.config();

const migrationsFolder = 'postgresql-migrations';

const schemaPath = path.join(__dirname, 'prisma', `postgresql-schema.prisma`);
const targetMigrationsPath = path.join(__dirname, 'prisma', migrationsFolder);
const activeMigrationsPath = path.join(__dirname, 'prisma', 'migrations');

// Helper to safely clear and recreate a directory natively
function cleanAndRecreateDir(dirPath) {
  if (fs.existsSync(dirPath)) {
    fs.rmSync(dirPath, { recursive: true, force: true });
  }
  fs.mkdirSync(dirPath, { recursive: true });
}

// Helper to copy directory contents natively
function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  if (!fs.existsSync(src)) return;
  
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (let entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Determine action from arguments
const action = process.argv[2];

try {
  if (action === 'generate') {
    console.log(`📦 Generating Prisma Client for postgresql...`);
    execSync(`npx prisma generate --schema "${schemaPath}"`, { stdio: 'inherit' });

  } else if (action === 'deploy') {
    console.log(`🚀 Preparing and deploying production migrations for postgresql...`);
    
    // Ensure the source custom migrations folder exists. In read-only environments, skip if it doesn't exist.
    if (!fs.existsSync(targetMigrationsPath)) {
      console.log(`⚠️ Migrations folder '${migrationsFolder}' not found. Falling back to prisma db push...`);
      execSync(`npx prisma db push --schema "${schemaPath}" --skip-generate`, { stdio: 'inherit' });
      
      console.log(`🌱 Seeding database...`);
      execSync(`npx prisma db seed`, { stdio: 'inherit' });
      return;
    }
    
    // Clean active migrations, copy custom ones over, then deploy
    cleanAndRecreateDir(activeMigrationsPath);
    copyDirSync(targetMigrationsPath, activeMigrationsPath);
    
    execSync(`npx prisma migrate deploy --schema "${schemaPath}"`, { stdio: 'inherit' });

    console.log(`🌱 Seeding database...`);
    execSync(`npx prisma db seed`, { stdio: 'inherit' });

  } else if (action === 'migrate') {
    console.log(`🛠️ Creating a new development migration for postgresql...`);
    
    // Run development migration
    execSync(`npx prisma migrate dev --schema "${schemaPath}"`, { stdio: 'inherit' });
    
    // Merge new migration files back into your custom folder
    copyDirSync(activeMigrationsPath, targetMigrationsPath);
    cleanAndRecreateDir(activeMigrationsPath);
    console.log(`✅ Migrations safely synced to ${migrationsFolder}`);

  } else {
    // Fallback for raw command string parsing if needed
    let rawCommand = process.argv.slice(2).join(' ');
    if (!rawCommand) {
      console.error("Error: Please provide an action (generate, deploy, migrate) or a command string.");
      process.exit(1);
    }
    execSync(rawCommand, { stdio: 'inherit' });
  }
} catch (error) {
  console.error(`❌ Execution failed during database script:`, error.message);
  process.exit(1);
}