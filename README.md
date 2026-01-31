# n8n MCP Server

OpenClaw와 n8n을 연동하기 위한 Model Context Protocol (MCP) 서버입니다.

## 🎯 목적

OpenClaw가 n8n 워크플로우를 직접 수정/관리할 수 있도록 MCP 프로토콜을 제공합니다.

## 🛠️ 기능

### Tools

| Tool Name | Description |
|-----------|-------------|
| `list_workflows` | n8n 워크플로우 목록 조회 |
| `get_workflow` | 특정 워크플로우의 상세 정보 조회 |
| `update_workflow` | 워크플로우 수정 (최소 필드 방식) |
| `activate_workflow` | 워크플로우 활성화/비활성화 |

## 📦 설치

```bash
# 의존성 설치
npm install

# 로컬 실행
npm start
```

## 🔧 환경 변수

| 변수 | 설명 | 예시 |
|-----|------|------|
| `N8N_API_BASE_URL` | n8n API Base URL | `https://primary-production-b43b.up.railway.app` |
| `N8N_API_KEY` | n8n API Key | (n8n 설정에서 생성) |
| `PORT` | 서버 포트 | `3000` |

## 🚀 Railway 배포

```bash
# Railway에 프로젝트 생성 후
# Procfile 설정: `web: node server.js`
# 환경 변수 설정:
# - N8N_API_BASE_URL
# - N8N_API_KEY
```

## 📡 API 엔드포인트

### Health Check
```
GET /
```

### MCP Tools List
```
GET /tools/list
```

### MCP Tools Call
```
POST /tools/call
{
  "name": "list_workflows",
  "arguments": {}
}

{
  "name": "get_workflow",
  "arguments": {
    "workflow_id": "7UhJ0GZUhIjNZBXf"
  }
}

{
  "name": "update_workflow",
  "arguments": {
    "workflow_id": "7UhJ0GZUhIjNZBXf",
    "modifications": {
      "node_id": "53d2e0cf-43ee-4671-9b53-4dc8e39d97e3",
      "param_key": "mode",
      "param_value": "append"
    }
  }
}

{
  "name": "activate_workflow",
  "arguments": {
    "workflow_id": "7UhJ0GZUhIjNZBXf",
    "action": "activate"
  }
}
```

## 🔍 사용 예시

### 워크플로우 목록 조회
```json
{
  "name": "list_workflows",
  "arguments": {}
}
```

### 특정 워크플로우 상세 조회
```json
{
  "name": "get_workflow",
  "arguments": {
    "workflow_id": "7UhJ0GZUhIjNZBXf"
  }
}
```

### 워크플로우 수정 (노드 파라미터 변경)
```json
{
  "name": "update_workflow",
  "arguments": {
    "workflow_id": "7UhJ0GZUhIjNZBXf",
    "modifications": {
      "node_id": "53d2e0cf-43ee-4671-9b53-4dc8e39d97e3",
      "param_key": "mode",
      "param_value": "append"
    }
  }
}
```

### 워크플로우 활성화
```json
{
  "name": "activate_workflow",
  "arguments": {
    "workflow_id": "7UhJ0GZUhIjNZBXf",
    "action": "activate"
  }
}
```

### 워크플로우 비활성화
```json
{
  "name": "activate_workflow",
  "arguments": {
    "workflow_id": "7UhJ0GZUhIjNZBXf",
    "action": "deactivate"
  }
}
```

## 🔧 워크플로우 수정 방식

### 최소 필드 방식
API 에러("request/body must NOT have additional properties")를 방지하기 위해, 다음 필드만 사용합니다:

```json
{
  "name": "워크플로우 이름",
  "nodes": [...],
  "connections": {...},
  "settings": {...}
}
```

불필요한 필드(예: `id`, `active`, `isArchived`, `updatedAt`, `createdAt`, `tags` 등)는 제외합니다.

## 🧪 테스트

```bash
# 로컬에서 서버 실행
npm start

# Health Check
curl http://localhost:3000/

# Tools List
curl http://localhost:3000/tools/list

# Tools Call
curl -X POST http://localhost:3000/tools/call \
  -H "Content-Type: application/json" \
  -d '{
    "name": "list_workflows",
    "arguments": {}
  }'
```

## 📝 참고

- 이 서버는 n8n API v1을 사용합니다
- 수정은 "최소 필드" 방식으로 수행하여 API 에러를 방지합니다
- 워크플로우를 수정할 때는 비활성화 → 수정 → 활성화 순서를 권장합니다

## 🤝 연동

### OpenClaw MCP Client
1. OpenClaw에서 MCP Server 추가
2. URL: (Railway 배포 URL)
3. 사용 가능한 툴 목록 확인 후 사용
