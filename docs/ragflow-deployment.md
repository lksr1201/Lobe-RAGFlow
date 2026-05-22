# RAGFlow Integration 部署指南

本文档描述如何部署包含 RAGFlow 集成的 LobeHub 版本。

## 前置条件

- Docker + Docker Compose
- RAGFlow 服务已部署并运行（参考 [RAGFlow 官方部署](https://github.com/infiniflow/ragflow)）
- GitHub 账号（用于推送代码和构建镜像）

## 部署步骤

### 1. 推送代码

```bash
git push -u ragflow feat/ragflow-integration
```

### 2. 构建 Docker 镜像

```bash
# 在项目根目录
docker build -t lobehub-ragflow:latest .
```

或使用 GitHub Actions / Docker Hub 自动构建。

### 3. 配置环境变量

复制示例配置：

```bash
cp docker-compose/deploy/.env.example docker-compose/deploy/.env
```

编辑 `.env`，**在原有配置基础上添加 RAGFlow 相关变量**：

```env
# === 原有配置（必须填写）===
LOBE_PORT=3210
KEY_VAULTS_SECRET=your-secret
AUTH_SECRET=your-auth-secret
POSTGRES_PASSWORD=your-postgres-password
RUSTFS_ACCESS_KEY=admin
RUSTFS_SECRET_KEY=your-rustfs-password

# === 新增：RAGFlow 配置 ===
# RAGFlow API 地址（如果 RAGFlow 与 LobeHub 在同一台机器，使用 host.docker.internal）
RAGFLOW_API_URL=http://host.docker.internal:9380

# RAGFlow API Token（在 RAGFlow 控制台生成）
RAGFLOW_API_TOKEN=your-ragflow-api-token
```

### 4. 启动服务

```bash
cd docker-compose/deploy
docker compose up -d
```

### 5. 验证部署

1. 打开 `http://localhost:3210`
2. 进入聊天界面
3. 点击输入框 "+" 按钮
4. 应看到 **RAGFlow** 选项，点击后显示可用数据集列表

## 网络配置说明

### RAGFlow 与 LobeHub 在同一台机器

使用 `host.docker.internal:9380` 从容器内访问宿主机的 RAGFlow 服务。

```env
RAGFLOW_API_URL=http://host.docker.internal:9380
```

### RAGFlow 在另一台机器（局域网 / 公网）

直接使用 IP 或域名：

```env
RAGFLOW_API_URL=http://192.168.1.100:9380
# 或
RAGFLOW_API_URL=https://ragflow.your-domain.com
```

### RAGFlow 也在 Docker Compose 中

如果 RAGFlow 也在同一个 Docker Compose 网络中，使用服务名：

```env
RAGFLOW_API_URL=http://ragflow:9380
```

## 故障排查

### 输入框没有显示 RAGFlow 选项

1. 检查环境变量是否正确传入容器：
   ```bash
   docker compose exec lobe env | grep RAGFLOW
   ```
2. 检查服务端配置是否生效：
   ```bash
   curl http://localhost:3210/api/global-config
   # 响应中应包含 "enableRagFlow": true
   ```

### RAGFlow 搜索失败

1. 检查 RAGFlow 服务是否可达：
   ```bash
   docker compose exec lobe curl -v ${RAGFLOW_API_URL}/api/v1/datasets
   ```
2. 查看 LobeHub 日志：
   ```bash
   docker compose logs lobe | grep -i ragflow
   ```

### 引用卡片不显示

1. 确认消息发送时确实选择了数据集
2. 检查浏览器控制台是否有报错
3. 确认 RAGFlow 搜索返回了结果（查看服务端日志）

## 环境变量参考

| 变量名              | 必填 | 说明              | 示例                               |
| ------------------- | ---- | ----------------- | ---------------------------------- |
| `RAGFLOW_API_URL`   | 是   | RAGFlow 服务地址  | `http://host.docker.internal:9380` |
| `RAGFLOW_API_TOKEN` | 是   | RAGFlow API Token | `ragflow-xxx`                      |

其余环境变量参见 [官方文档](https://lobehub.com/docs/self-hosting/environment-variables)。
