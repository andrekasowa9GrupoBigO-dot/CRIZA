"""
Fase 7 — Autenticação & Perfis
Endpoints: register, login, logout, me
Usa Supabase Auth via REST (sem dependências extras).
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, EmailStr, field_validator

from app.core.config import settings

logger = logging.getLogger("criza.auth")
router = APIRouter(prefix="/api/auth", tags=["auth"])

# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def password_min(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError("A palavra-passe deve ter pelo menos 6 caracteres.")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user_id: str
    email: str
    name: str | None = None
    expires_at: int | None = None


class UserProfile(BaseModel):
    user_id: str
    email: str
    name: str | None = None
    created_at: str | None = None


# ---------------------------------------------------------------------------
# Supabase Auth helper
# ---------------------------------------------------------------------------

SUPA_AUTH = f"{settings.supabase_url}/auth/v1"
SUPA_REST = f"{settings.supabase_url}/rest/v1"
HEADERS_ANON = {
    "apikey": settings.supabase_key,
    "Content-Type": "application/json",
}


def _bearer_headers(token: str) -> dict:
    return {
        "apikey": settings.supabase_key,
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }


async def _supabase_auth_post(path: str, payload: dict) -> dict:
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.post(
            f"{SUPA_AUTH}{path}",
            headers=HEADERS_ANON,
            json=payload,
        )
    if r.status_code >= 400:
        detail = r.json().get("error_description") or r.json().get("msg") or r.text
        raise HTTPException(status_code=r.status_code, detail=detail)
    return r.json()


async def _supabase_auth_get(path: str, token: str) -> dict:
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"{SUPA_AUTH}{path}",
            headers=_bearer_headers(token),
        )
    if r.status_code >= 400:
        raise HTTPException(status_code=401, detail="Token inválido ou expirado.")
    return r.json()


def _profile_from_user(user: dict) -> UserProfile:
    meta = user.get("user_metadata") or {}
    return UserProfile(
        user_id=user.get("id", ""),
        email=user.get("email", ""),
        name=meta.get("name"),
        created_at=user.get("created_at"),
    )


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest):
    """Regista um novo utilizador no Supabase Auth."""
    data = await _supabase_auth_post(
        "/signup",
        {"email": payload.email, "password": payload.password, "data": {"name": payload.name}},
    )
    user = data.get("user") or {}
    session = data.get("session") or {}
    access_token = session.get("access_token", "")

    # Tenta criar perfil na tabela users (ignora se já existe)
    if user.get("id") and access_token:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.post(
                    f"{SUPA_REST}/users",
                    headers={**_bearer_headers(access_token), "Prefer": "resolution=ignore-duplicates"},
                    json={
                        "id": user["id"],
                        "email": payload.email,
                        "name": payload.name,
                        "role": "student",
                        "created_at": datetime.now(timezone.utc).isoformat(),
                    },
                )
        except Exception as err:
            logger.warning("Não foi possível criar perfil extra: %s", err)

    return AuthResponse(
        access_token=access_token,
        user_id=user.get("id", ""),
        email=user.get("email", payload.email),
        name=payload.name,
        expires_at=session.get("expires_at"),
    )


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest):
    """Autentica um utilizador e devolve um JWT."""
    data = await _supabase_auth_post(
        "/token?grant_type=password",
        {"email": payload.email, "password": payload.password},
    )
    user = data.get("user") or {}
    name = (user.get("user_metadata") or {}).get("name")

    return AuthResponse(
        access_token=data.get("access_token", ""),
        user_id=user.get("id", ""),
        email=user.get("email", payload.email),
        name=name,
        expires_at=data.get("expires_at"),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(authorization: str = Header(...)):
    """Invalida o token JWT no Supabase."""
    token = authorization.removeprefix("Bearer ").strip()
    async with httpx.AsyncClient(timeout=10.0) as client:
        await client.post(
            f"{SUPA_AUTH}/logout",
            headers=_bearer_headers(token),
        )


@router.get("/me", response_model=UserProfile)
async def me(authorization: str = Header(...)):
    """Devolve o perfil do utilizador autenticado."""
    token = authorization.removeprefix("Bearer ").strip()
    user = await _supabase_auth_get("/user", token)
    return _profile_from_user(user)


@router.get("/profiles", response_model=list[UserProfile])
async def profiles(authorization: str = Header(...)):
    """Devolve os perfis associados ao utilizador autenticado."""
    token = authorization.removeprefix("Bearer ").strip()
    user = await _supabase_auth_get("/user", token)
    return [_profile_from_user(user)]
