from fastapi import FastAPI

from ia.api import ia_lifespan
from ia.api import router as ia_router

from .v1.analytics_api import analytics_router
from .v1.api_key_api import api_key_router
from .v1.auth_api import auth_router
from .v1.doublefa_api import doublefa_router
from .v1.notification_api import notif_router
from .v1.oauth_api import oauth_router
from .v1.organisation_api import organisation_router
from .v1.scan_api import scan_router

app = FastAPI(title="transcendence API", lifespan=ia_lifespan)
app.include_router(notif_router)
app.include_router(auth_router)
app.include_router(ia_router)
app.include_router(oauth_router)
app.include_router(scan_router)
app.include_router(organisation_router)
app.include_router(analytics_router)
app.include_router(doublefa_router)
app.include_router(api_key_router)


@app.get("/")
async def root():
    return {"message": "Hello from the trancendence"}
