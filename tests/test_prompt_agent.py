from pathlib import Path

PROMPT = (Path(__file__).parent.parent / "ia" / "prompt_agent.md").read_text(encoding="utf-8")

# Phrases dont l'agent dépend : si l'une disparaît du prompt, un réglage a été écrasé.
INDISPENSABLES = ("ON MANGE QUOI CETTE SEMAINE", "« Liste des recettes »", "« Remplir le planning »", "UNE SEULE FOIS",
                  "Restes :", "« Chercher par ingrédients »", "Historique :", "Listes de la maison", "sans demander de confirmation")


def test_le_prompt_de_l_agent_garde_ses_consignes():
    assert [p for p in INDISPENSABLES if p not in PROMPT] == []


def test_les_pates_ne_sont_pas_exclues_des_restes():
    assert "Jamais de restes pour les pâtes" not in PROMPT
