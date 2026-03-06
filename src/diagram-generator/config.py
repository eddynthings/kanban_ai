from typing import Union, Literal

class DiagramConfig:
    def __init__(
        self,
        diagram_type: Literal['component', 'sequence', 'flow', 'data_flow'],
        source_path: str,
        output_format: Literal['png', 'svg', 'pdf']
    ):
        self.diagram_type = diagram_type
        self.source_path = source_path
        self.output_format = output_format

    def validate(self) -> bool:
        if self.diagram_type not in ['component', 'sequence', 'flow', 'data_flow']:
            return False
        if self.output_format not in ['png', 'svg', 'pdf']:
            return False
        return True