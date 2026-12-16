"""Assistant d'ajout : aucune question (une seule instance, via single_config_entry)."""

from __future__ import annotations

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

from . import DOMAIN


class RecettesConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title="Recettes", data={})
        return self.async_show_form(step_id="user")
