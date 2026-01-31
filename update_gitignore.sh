#!/bin/bash

# 깃허브에 .gitignore 업로드 및 커밋

cd /data/workspace/n8n-mcp-server

echo "1. .gitignore 파일 깃허브에 업로드..."
curl -X PUT "https://api.github.com/repos/eohjun/n8n-mcp-server/contents/.gitignore" \
  -H "Authorization: Bearer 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" \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Add .gitignore to exclude .env and other sensitive files",
    "content": "# Environment variables\n.env\n.env.local\n\n# Logs\nnpm-debug.log*\n\n# Dependencies\nnode_modules/\n\n# Git\n.git/\n"
  }' | python3 -c "import sys, json; d = json.load(sys.stdin); print(f'.gitignore 업로드: {d.get(\"content\", {}).get(\"name\", \".gitignore\")}')"

echo ""
echo "2. 로컬 .gitignore 확인..."
cat .gitignore

echo ""
echo "3. .gitignore 파일 깃허브 정보 확인..."
curl -s -H "Authorization: Bearer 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" \
  "https://api.github.com/repos/eohjun/n8n-mcp-server/contents/.gitignore" | python3 -c "import sys, json; d = json.load(sys.stdin); print(f'SHA: {d.get(\"sha\", \"N/A\")}')"
