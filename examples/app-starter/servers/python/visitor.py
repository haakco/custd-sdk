"""Who Custd says is calling, read the two ways a hosted app can."""

import os

from custd import forwarded_visitor_address, verify_custd_visitor_address
from starlette.requests import Request
from starlette.responses import JSONResponse


async def show_visitor(request: Request) -> JSONResponse:
    """A null way could not tell. Use the address for rate limits and abuse controls, never one
    the caller can choose."""
    # The signed header: Custd signs the address, and the app holds only the public key.
    signed = verify_custd_visitor_address(
        os.environ.get("CUSTD_VISITOR_PUBLIC_KEY"),
        os.environ.get("CUSTD_ENVIRONMENT_ID"),
        request.headers.get("x-custd-visitor-address"),
    )
    # The forwarded chain: read from the right, past Custd's proxies.
    forwarded = forwarded_visitor_address(
        ",".join(request.headers.getlist("x-forwarded-for")),
        os.environ.get("CUSTD_TRUSTED_PROXY_CIDRS"),
    )
    return JSONResponse({"address": signed or forwarded, "signed": signed, "forwarded": forwarded})
