/**
 * n8n MCP Server (Enhanced Error Handling)
 * OpenClaw와 n8n 연동을 위한 Model Context Protocol 서버
 * Enhanced with better error handling and logging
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

// ==================== 미들웨어 설정 ====================

// 1. 로깅 미들웨어
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  console.log(`Headers: ${JSON.stringify(req.headers)}`);
  console.log(`Body: ${JSON.stringify(req.body)}`);
  next();
});

// 2. 기본 설정
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 3. 추가 body-parser 설정
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// 4. CORS 설정
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  next();
});

// ==================== 에러 핸들러 ====================

// 요청 본문 에러 핸들러
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.error('Body Parse Error:', err);
    return res.status(400).json({
      error: 'Invalid JSON',
      message: err.message,
      body: req.body
    });
  }
  next();
});

// 전역 에러 핸들러
app.use((err, req, res, next) => {
  console.error('Global Error Handler:', err);
  console.error('Stack Trace:', err.stack);
  
  res.status(err.status || 500).json({
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    body: req.body
  });
});

// ==================== MCP 툴 정의 ====================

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
  console.log('[Health Check] Server is running');
  res.json({
    status: 'ok',
    name: 'n8n MCP Server',
    version: '1.0.2',
    tools_available: TOOLS.map(t => t.name),
    n8n_api_configured: !!N8N_API_KEY,
    n8n_api_base_url: N8N_API_BASE_URL
  });
});

/**
 * @route GET /tools/list
 * MCP 툴 목록 반환
 */
app.get('/tools/list', (req, res) => {
  console.log('[Tools List] Returning tools list');
  res.json({
    tools: TOOLS
  });
});

/**
 * @route POST /tools/call
 * MCP 툴 실행
 */
app.post('/tools/call', async (req, res, next) => {
  console.log('[Tools Call] Received request');
  
  // 요청 본문 유효성 체크
  if (!req.body) {
    console.error('[Tools Call] Request body is empty');
    return res.status(400).json({
      error: 'Request body is required',
      body: null
    });
  }

  const { name, arguments } = req.body;
  console.log(`[Tools Call] Tool: ${name}, Arguments: ${JSON.stringify(arguments)}`);

  // 툴 이름 유효성 체크
  if (!name) {
    console.error('[Tools Call] Tool name is missing');
    return res.status(400).json({
      error: 'Tool name is required',
      available_tools: TOOLS.map(t => t.name)
    });
  }

  try {
    let result;

    console.log(`[Tools Call] Executing tool: ${name}`);
    
    switch (name) {
      case 'list_workflows':
        result = await listWorkflows();
        break;
      
      case 'get_workflow':
        if (!arguments || !arguments.workflow_id) {
          throw new Error('workflow_id is required for get_workflow tool');
        }
        result = await getWorkflow(arguments.workflow_id);
        break;
      
      case 'update_workflow':
        if (!arguments || !arguments.workflow_id || !arguments.modifications) {
          throw new Error('workflow_id and modifications are required for update_workflow tool');
        }
        result = await updateWorkflow(arguments.workflow_id, arguments.modifications);
        break;
      
      case 'activate_workflow':
        if (!arguments || !arguments.workflow_id || !arguments.action) {
          throw new Error('workflow_id and action are required for activate_workflow tool');
        }
        result = await activateWorkflow(arguments.workflow_id, arguments.action);
        break;
      
      default:
        const availableTools = TOOLS.map(t => t.name);
        console.error(`[Tools Call] Tool not found: ${name}. Available: ${availableTools.join(', ')}`);
        return res.status(404).json({
          error: `Tool not found: ${name}`,
          available_tools: availableTools
        });
    }

    console.log(`[Tools Call] Tool executed successfully: ${name}`);
    res.json({
      result: result
    });

  } catch (error) {
    console.error('[Tools Call] Error executing tool:', error);
    console.error('[Tools Call] Stack Trace:', error.stack);
    
    // 에러 타입에 따른 적절한 상태 코드 반환
    const statusCode = error.response?.status || error.code || 500;
    
    res.status(statusCode).json({
      error: error.message,
      stack: error.stack,
      tool_name: name,
      tool_arguments: arguments
    });
  }
});

// ==================== 툴 구현 ====================

/**
 * 워크플로우 목록 조회
 */
async function listWorkflows() {
  console.log('[listWorkflows] Fetching workflows from n8n API');
  
  try {
    const response = await axios.get(`${N8N_API_BASE_URL}/api/v1/workflows`, {
      headers: getHeaders()
    });

    console.log('[listWorkflows] n8n API response status:', response.status);
    
    const workflows = response.data?.data || [];
    console.log('[listWorkflows] Workflows count:', workflows.length);
    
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
  } catch (error) {
    console.error('[listWorkflows] n8n API Error:', error.message);
    if (error.response) {
      console.error('[listWorkflows] n8n API Response Status:', error.response.status);
      console.error('[listWorkflows] n8n API Response Data:', error.response.data);
    }
    throw new Error(`Failed to fetch workflows: ${error.message}`);
  }
}

/**
 * 특정 워크플로우 상세 조회
 */
async function getWorkflow(workflowId) {
  console.log(`[getWorkflow] Fetching workflow: ${workflowId}`);
  
  try {
    const response = await axios.get(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}`, {
      headers: getHeaders()
    });

    console.log('[getWorkflow] n8n API response status:', response.status);
    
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
  } catch (error) {
    console.error(`[getWorkflow] n8n API Error for workflow ${workflowId}:`, error.message);
    if (error.response) {
      console.error('[getWorkflow] n8n API Response Status:', error.response.status);
      console.error('[getWorkflow] n8n API Response Data:', error.response.data);
    }
    throw new Error(`Failed to fetch workflow ${workflowId}: ${error.message}`);
  }
}

/**
 * 워크플로우 수정 (최소 필드 방식)
 */
async function updateWorkflow(workflowId, modifications) {
  console.log(`[updateWorkflow] Updating workflow: ${workflowId}`);
  console.log(`[updateWorkflow] Modifications:`, modifications);
  
  try {
    // 1. 워크플로우 다운로드
    console.log('[updateWorkflow] Step 1: Fetching current workflow');
    const getResponse = await axios.get(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}`, {
      headers: getHeaders()
    });

    console.log('[updateWorkflow] Step 1: Workflow fetched successfully');
    const workflow = getResponse.data;
    
    // 2. 노드 수정
    console.log('[updateWorkflow] Step 2: Modifying node');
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
        nodes[i] = nodeModified = true;
        
        console.log(`[updateWorkflow] Node modified: ${nodes[i].name} (ID: ${node_id})`);
        console.log(`[updateWorkflow] ${param_key}: ${param_value}`);
        
        break;
      }
    }
    
    if (!nodeModified) {
      console.error(`[updateWorkflow] Node not found: ${node_id}`);
      throw new Error(`Node not found: ${node_id}`);
    }
    
    // 3. 최소 필드만 추출 (API 에러 방지)
    console.log('[updateWorkflow] Step 3: Extracting minimal fields');
    const minimalData = {
      name: workflow.name,
      nodes: nodes,
      connections: workflow.connections || {},
      settings: workflow.settings || {}
    };
    
    // 4. 워크플로우 업데이트
    console.log('[updateWorkflow] Step 4: Updating workflow via n8n API');
    const putResponse = await axios.put(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}`, minimalData, {
      headers: getHeaders()
    });

    console.log('[updateWorkflow] Step 4: Workflow updated successfully');
    
    return {
      message: 'Workflow updated successfully',
      workflow_id: putResponse.data.id,
      name: putResponse.data.name,
      modified_node: {
        id: node_id,
        [param_key]: param_value
      }
    };
  } catch (error) {
    console.error('[updateWorkflow] Error:', error.message);
    if (error.response) {
      console.error('[updateWorkflow] n8n API Response Status:', error.response.status);
      console.error('[updateWorkflow] n8n API Response Data:', error.response.data);
    }
    throw new Error(`Failed to update workflow: ${error.message}`);
  }
}

/**
 * 워크플로우 활성화/비활성화
 */
async function activateWorkflow(workflowId, action) {
  const endpoint = action === 'activate' ? 'activate' : 'deactivate';
  console.log(`[activateWorkflow] ${action} workflow: ${workflowId}`);
  
  try {
    const response = await axios.post(`${N8N_API_BASE_URL}/api/v1/workflows/${workflowId}/${endpoint}`, {}, {
      headers: getHeaders()
    });

    console.log('[activateWorkflow] Workflow status updated successfully');
    
    return {
      message: `Workflow ${action}d successfully`,
      workflow_id: response.data.id,
      name: response.data.name,
      active: response.data.active
    };
  } catch (error) {
    console.error('[activateWorkflow] Error:', error.message);
    if (error.response) {
      console.error('[activateWorkflow] n8n API Response Status:', error.response.status);
      console.error('[activateWorkflow] n8n API Response Data:', error.response.data);
    }
    throw new Error(`Failed to ${action} workflow: ${error.message}`);
  }
}

// 서버 시작
app.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('n8n MCP Server Started');
  console.log('='.repeat(60));
  console.log(`Port: ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`n8n API Base URL: ${N8N_API_BASE_URL}`);
  console.log(`n8n API Key: ${N8N_API_KEY ? 'Configured' : 'NOT CONFIGURED'}`);
  console.log(`Tools available: ${TOOLS.map(t => t.name).join(', ')}`);
  console.log('='.repeat(60));
});
