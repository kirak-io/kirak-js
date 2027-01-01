# SPDX-License-Identifier: MIT
"""Minimal Kirak app for the kirak-js integration harness."""
from kirak import create_kirak_app
from kirak.core.context import as_system


def on_kirak_ready(kirak):
    # Kirak always requires email verification; the tests sign in right after
    # registering, so this test app marks every new user verified. An email starting with
    # "admin" also gets the admin role, for the operations only an admin may call.
    @kirak.auth.hook("after_register")
    async def mark_verified(result):
        if result.get("status") != "success":
            return result
        user = result["data"]["user"]
        data = {"is_verified": True}
        if user["email"].startswith("admin"):
            data["role"] = "admin"
        with as_system():
            await kirak.update("users", {"id": user["user_id"]}, data)
        return result


app = create_kirak_app(models_path="./models/models.json", on_kirak_ready=on_kirak_ready)
