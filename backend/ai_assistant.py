"""AI service integration boundary.

No model provider is configured in this project. The frontend currently uses
transparent local parsing and never treats this module as a connected AI.
"""


class AssistantNotConfiguredError(RuntimeError):
    """Raised when an assistant request is made without a configured provider."""


def prepare_suggestion(_message, _context=None):
    """Fail explicitly until a real AI provider is configured."""
    raise AssistantNotConfiguredError(
        "AI assistant is not connected. Configure a provider before enabling this endpoint."
    )
