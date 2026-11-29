"""CRIZA Database Initialization Script
Executa as migrações SQL e seeds na base de dados configurada em DATABASE_URL.
"""

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

# Ajustar PYTHONPATH para aceder à app
ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "backend"))

from app.core.config import settings
from app.core.database import check_database_status, get_engine, normalize_database_url
from sqlalchemy import text


MIGRATIONS = [
    ROOT_DIR / "database" / "migrations" / "001_initial_schema.sql",
    ROOT_DIR / "database" / "migrations" / "002_knowledge_pgvector.sql",
    ROOT_DIR / "database" / "seeds" / "001_initial_seeds.sql",
]


async def run_sql_file(connection, file_path: Path) -> None:
    print(f"-> A executar {file_path.name}...")
    sql_content = file_path.read_text(encoding="utf-8")
    # Remover comandos de extensão se não houver privilégios de superuser em cloud poolers
    statements = [stmt.strip() for stmt in sql_content.split(";") if stmt.strip()]
    for statement in statements:
        try:
            await connection.execute(text(statement))
        except Exception as error:
            # Reportar erro mas continuar se for aviso de extensão já existente
            err_msg = str(error).lower()
            if "already exists" in err_msg or "extension" in err_msg:
                print(f"   [AVISO] {statement[:50]}... ({error})")
            else:
                raise error


async def main() -> None:
    print("=" * 60)
    print("       CRIZA — INICIALIZADOR DE BASE DE DADOS")
    print("=" * 60)

    db_url = normalize_database_url(settings.database_url)
    if not db_url:
        print("[ERRO] Nenhuma DATABASE_URL definida no ficheiro backend/.env.")
        print("Adicione a sua string de ligação no ficheiro backend/.env, por exemplo:")
        print("DATABASE_URL=postgresql+asyncpg://postgres:[SUA_SENHA]@localhost:5432/criza")
        print("Ou para Supabase:")
        print("DATABASE_URL=postgresql+asyncpg://postgres.[REF]:[SENHA]@aws-0-[REGIAO].pooler.supabase.com:6543/postgres")
        sys.exit(1)

    print(f"[OK] DATABASE_URL detetada.")
    engine = get_engine()
    if not engine:
        print("[ERRO] Não foi possível instanciar o motor de ligação.")
        sys.exit(1)

    try:
        async with engine.begin() as connection:
            for migration_file in MIGRATIONS:
                if migration_file.exists():
                    await run_sql_file(connection, migration_file)
                else:
                    print(f"[AVISO] Ficheiro não encontrado: {migration_file}")

        print("\n[SUCESSO] Todas as migrações e seeds foram executadas com êxito!")
        status = await check_database_status()
        print(f"Status: {status.get('status')} | Tabelas criadas: {status.get('table_count')} | pgvector: {status.get('pgvector_active')}")
    except Exception as error:
        print(f"\n[ERRO NA EXECUÇÃO]: {error}")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
