#!/bin/bash

echo "🚀 Setting up PM Desktop Tool..."
echo ""

# Check Node.js version
echo "📦 Checking Node.js version..."
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    echo "   Visit: https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version 18+ required. Current version: $(node -v)"
    echo "   Please upgrade Node.js: https://nodejs.org/"
    exit 1
fi

echo "✅ Node.js $(node -v) detected"
echo ""

# Install dependencies
echo "📥 Installing dependencies..."
npm install

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies"
    exit 1
fi

echo ""
echo "✅ Setup complete!"
echo ""
echo "🎯 Next steps:"
echo ""
echo "  1. Start development mode:"
echo "     npm run dev"
echo ""
echo "  2. Build for production:"
echo "     npm run build:mac"
echo ""
echo "  3. Read the quick start guide:"
echo "     cat QUICKSTART.md"
echo ""
echo "📖 Full documentation: README.md"
echo ""
echo "Happy organizing! 📋"
