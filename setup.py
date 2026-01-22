# -*- coding: utf-8 -*-
"""
映射点数据生成工具 - cx_Freeze 打包配置
运行: python setup.py build
"""

import sys
from cx_Freeze import Executable, setup

# 项目依赖
required_packages = [
    "os",
    "sys",
    "json",
    "io",
    "webbrowser",
    "threading",
    "fastapi",
    "uvicorn",
    "pydantic",
    "pandas",
    "openpyxl",
    "starlette",
    "anyio",
    "asyncio",
    "multipart",
]

# 需打包的外部文件/目录
include_files = [
    ("template", "template"),
    ("data", "data"),
    ("propagation", "propagation"),
]

build_exe_options = {
    "packages": required_packages,
    "excludes": ["tkinter", "PyQt5", "matplotlib", "PIL", "scipy", "sklearn"],
    "include_files": include_files,
    "build_exe": "dist/映射点",
}

# 平台适配
base = None

setup(
    name="映射点",
    version="1.0",
    description="映射点数据生成工具",
    options={"build_exe": build_exe_options},
    executables=[
        Executable(
            script="server/main.py",
            base=base,
            target_name="映射点",
        )
    ],
)
