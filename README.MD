# 映射点 - 点表批量处理工具

一个用于生成和管理映射点数据配置的 Web 工具，支持数据生成、模板管理、映射表管理和传播规则配置。

## 功能特性

- 数据生成
- 模板文件管理（上传、编辑、删除）
- 映射表管理（上传、编辑、删除）
- 传播规则配置


## 技术栈

- 前端：Vue 3 + Vite + Element Plus + TailwindCSS
- 后端：Python + FastAPI
- 部署：Docker

---

# 运行方式

## 1. 创建 docker-compose.yml 文件

```yaml
version: '3.8'

services:
  mapping-point-tool:
    image: harbor.magusiot.cn:9443/magus/mapping-point-tool:latest
    container_name: mapping-point-tool
    restart: unless-stopped
    ports:
      - "8000:8000"
    volumes:
      # 数据持久化挂载
      - ./data:/app/data
      - ./template:/app/template
      - ./propagation:/app/propagation
    environment:
      - TZ=Asia/Shanghai
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 5s
```

## 2. 首次部署

首次部署需要从镜像中复制初始数据到本地目录：

```yaml
# 拉取镜像
docker pull harbor.magusiot.cn:9443/magus/mapping-point-tool:latest

# 创建临时容器并复制初始数据
docker run -d --name temp-mapping-point-tool harbor.magusiot.cn:9443/magus/mapping-point-tool:latest
docker cp temp-mapping-point-tool:/app/data ./data
docker cp temp-mapping-point-tool:/app/template ./template
docker cp temp-mapping-point-tool:/app/propagation ./propagation
docker rm -f temp-mapping-point-tool

# 启动服务
docker compose up -d
```

## 3. 启动服务

```bash
docker compose up -d
```

## 4. 终止服务

```bash
docker compose down
```

## 5. 更新镜像

```bash
# 拉取最新镜像
docker compose pull

# 重启服务（数据会保留）
docker compose down && docker compose up -d
```

## 6. 查看日志

```bash
docker compose logs -f
```

---

## 访问地址

服务启动后，访问：http://localhost:8000

## 数据存储

| 目录 | 用途 |
|------|------|
| ./data | 映射表数据 |
| ./template | 模板文件 |
| ./propagation | 传播规则配置 |
