import asyncio
from app.core.config import settings
from app.core.model_gateway import model_gateway

async def main():
    print('App:', settings.app_name, 'v', settings.app_version)
    print('AI Provider:', settings.ai_provider)
    print('Gemini Key:', 'loaded' if settings.gemini_api_key else 'missing')
    health = await model_gateway.health_check()
    print('Health check:', health)
    
    # Test the master graph
    from app.agents.graphs.master_graph import master_graph
    state = await master_graph.ainvoke({
        "conversation_id": "test-123",
        "message": "O que é hipertensão arterial?",
        "history": [],
        "force_anatomy": False,
    })
    print('Intent:', state.get('intent'))
    print('Agent:', state.get('agent_name'))
    print('Reply:', state.get('reply')[:100] + "..." if state.get('reply') else 'N/A')

asyncio.run(main())