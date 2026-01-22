# 方案二：从源码构建（推荐用于 Docker 部署）
# 多阶段构建：先构建前端，再打包后端
#
# 使用方法：
#   docker build -t 映射点:latest .
#   docker run -p 8000:8000 映射点:latest

ARG NODE_IMAGE=node:20-alpine
ARG PYTHON_IMAGE=python:3.11-slim

# ==================== 阶段一：构建前端 ====================
FROM ${NODE_IMAGE} AS frontend-builder

WORKDIR /build

# 复制前端项目文件
COPY frontend/package*.json ./

# 安装依赖
RUN npm install

# 复制前端源码
COPY frontend/ ./

# 构建前端
RUN npm run build


# ==================== 阶段二：最终镜像 ====================
FROM ${PYTHON_IMAGE}

LABEL maintainer="映射点数据生成工具"
LABEL description="映射点数据生成工具 - 源码构建版本"

# 设置工作目录
WORKDIR /app

# 设置环境变量
ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8
ENV TZ=Asia/Shanghai
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# 安装系统依赖
RUN apt-get update && apt-get install -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# 复制后端依赖文件
COPY server/requirements.txt ./

# 安装 Python 依赖
RUN pip install --no-cache-dir -r requirements.txt

# 复制后端代码
COPY server/ ./server/

# 从前端构建阶段复制构建产物
COPY --from=frontend-builder /build/dist ./static/

# 创建数据目录
RUN mkdir -p /app/data /app/template /app/propagation

# 复制模板文件
COPY data/ ./data/
COPY template/ ./template/
COPY propagation/ ./propagation/

# 暴露端口
EXPOSE 8000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/api/health || exit 1

# 启动命令
CMD ["python", "server/main.py"]
