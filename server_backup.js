/**
 * n8n MCP Server
 * OpenClaw와 n8n 연동을 위한 Model Context Protocol 서버
 */

require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

// n8n API 설정
const N8N_API_BASE_URL = process.env.N8N_API_BASE_URL || 'https://primary-production-b43b.up.railway.app';
const N8N_API_KEY = process.env.N8N_API_KEY;

// API 헤더 생성
const getHeaders = () => ({
  'Content-Type': 'application/json',
  'X-N8N-API-KEY': N8N_API_KEY
});

// MCP 툴 정의
const TOOLS = [
  {
    name: 'list_workflows',
    description: 'n8n 워크플로우 목록을 조회합니다',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_workflow',
    description: '특정 워크플로우의 상세 정보를 조회합니다',
    inputSchema: {
      type: 'object',
      properties: {
        workflow_id: {
          type: 'string',
          description: '워크플로우 ID'
        }
      },
      required: ['workflow_id']
    }
  },
  {
    name: 'update_workflow',
    description: '워크플로우를 수정합니다 (최소 필드 방식으로 name, nodes, connections, settings만 업데이트)',
    inputSchema: {
      type: 'object',
      properties: {
        workflow_id: {
          type: 'string',
          description: '워크플로우 ID'
        },
        modifications: {
          type: 'object',
          description: '수정할 내용 (예: 특정 노드의 파라미터 변경)',
          properties: {
            node_id: {
              type: 'string',
              description: '수정할 노드 ID'
            },
            param_key: {
              type: 'string',
              description: '파라미터 키 (예: mode)'
            },
            param_value: {
              type: 'string',
              description: '파라미터 값 (예: append)'
            }
          },
          required: ['node_id', 'param_key', 'param_value']
        }
      },
      required: ['workflow_id', 'modifications']
    }
  },
  {
    name: 'activate_workflow',
    description: '워크플로우를 활성화하거나 비활성화합니다',
    inputSchema: {
      type: 'object',
      properties: {
        workflow_id: {
          type: 'string',
          description: '워크플로우 ID'
        },
        action: {
          type: 'string',
          enum: ['activate', 'deactivate'],
          description: '활성화 또는 비활성화'
        }
      },
      required: ['workflow_id', 'action']
    }
  }
];

/**
 * @route GET /
 * 헬스체크
 */
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    name: 'n8n MCP Server',
    version: '1.0.0'
  });
});

/**
 * @route GET /tools/list
 * MCP 툴 목록 반환
 */
app.get('/tools/list', (req, res) => {
  res.json({
    tools: TOOLS
  });
});

/**
 * @route POST /tools/call
 * MCP 툴 실행
 */
app.post('/tools/call', async (req, res) => {
  const { name, arguments } = req.body;

  try {
    let result;

    switch (name) {
      case 'list_workflows':
        result = await listWorkflows();
        break;
      
      case 'get_workflow':
        result = await getWorkflow(arguments.workflow_id);
        break;
      
      case 'update_workflow':
        result = await updateWorkflow(arguments.workflow_id, arguments.modifications);
        break;
      
      case 'activate_workflow':
        result = await activateWorkflow(arguments.workflow_id, arguments.action);
        break;
      
      default:
        return res.status(404).json({
          error: `Tool not found: ${name}`
        });
    }

    res.json({
      result: result
    });

  } catch (error) {
    console.error('Error executing tool:', error);
    res.status(500).json({
      error: error.message,
      stack: error.stack
    });
  }
});

// ==================== 툴 구현 ====================

/**
 * 워크플로우 목록 조회
 */
async function listWorkflows() {
  const response = await axios.get(`${N8N_API_BASE_URL}/api/v1/workflows`, {
    headers: getHeaders()
  });

  const workflows = response.data.data || [];
  
  return {
    count: workflows.length,
    workflows: workflows.map(wf => ({
      id: wf.id,
      name: wf.name,
      active: wf.active,
      created_at: wf.createdAt,
      updated_at: wf.updatedAt
    }))
  };
}

/**
 * 특정 워크플로우 상세 조회
 */
async function getWorkflow(workflowId) {
  const response = await axios.get(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}`, {
    headers: getHeaders()
  });

  const workflow = response.data;
  
  return {
    id: workflow.id,
    name: workflow.name,
    active: workflow.active,
    nodes_count: workflow.nodes?.length || 0,
    created_at: workflow.createdAt,
    updated_at: workflow.updatedAt,
    nodes: workflow.nodes?.map(node => ({
      id: node.id,
      name: node.name,
      type: node.type,
      position: node.position
    })) || []
  };
}

/**
 * 워크플로우 수정 (최소 필드 방식)
 */
async function updateWorkflow(workflowId, modifications) {
  // 1. 워크플로우 다운로드
  const getResponse = await axios.get(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}`, {
    headers: getHeaders()
  });
  
  const workflow = getResponse.data;
  
  // 2. 노드 수정
  const nodes = workflow.nodes || [];
  const { node_id, param_key, param_value } = modifications;
  
  let nodeModified = false;
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].id === node_id) {
      // 파라미터 수정
      if (!nodes[i].parameters) {
        nodes[i].parameters = {};
      }
      
      nodes[i].parameters[param_key] = param_value;
      nodeModified = true;
      break;
    }
  }
  
  if (!nodeModified) {
    throw new Error(`Node not found: ${node_id}`);
  }
  
  // 3. 최소 필드만 추출 (API 에러 방지)
  const minimalData = {
    name: workflow.name,
    nodes: nodes,
    connections: workflow.connections || {},
    settings: workflow.settings || {}
  };
  
  // 4. 워크플로우 업데이트
  const putResponse = await axios.put(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}`, minimalData, {
    headers: getHeaders()
  });
  
  return {
    message: 'Workflow updated successfully',
    workflow_id: putResponse.data.id,
    name: putResponse.data.name,
    modified_node: {
      id: node_id,
      [param_key]: param_value
    }
  };
}

/**
 * 워크플로우 활성화/비활성화
 */
async function activateWorkflow(workflowId, action) {
  const endpoint = action === 'activate' ? 'activate' : 'deactivate';
  
  const response = await axios.post(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}/${endpoint}`, {}, {
    headers: getHeaders()
  });
  
  return {
    message: `Workflow ${action}d successfully`,
    workflow_id: response.data.id,
    name: response.data.name,
    active: response.data.active
  };
}

// 서버 시작
app.listen(PORT, () => {
  console.log(`n8n MCP Server running on port ${PORT}`);
  console.log(`n8n API Base URL: ${N8N_API_BASE_URL}`);
  console.log(`Tools available: ${TOOLS.map(t => t.name).join(', ')}`);
});
