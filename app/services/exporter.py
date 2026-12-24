import io

from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

_HEADER_FONT = Font(bold=True, color="FFFFFF")
_HEADER_FILL = PatternFill(fgColor="813355", fill_type="solid")


def _cell(sheet, value, header=False):
    if isinstance(value, str):
        value = ILLEGAL_CHARACTERS_RE.sub("", value)
    cell = WriteOnlyCell(sheet, value=value)
    if isinstance(value, str):
        # Keep all user and model text literal, including values starting with "=".
        cell.data_type = "s"
    if header:
        cell.font, cell.fill = _HEADER_FONT, _HEADER_FILL
    return cell


def _sheet(book: Workbook, title: str, columns: dict[str, int], rows: list[dict]) -> None:
    sheet = book.create_sheet(title)
    sheet.freeze_panes = "A2"
    for index, width in enumerate(columns.values(), 1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    sheet.append([_cell(sheet, key, header=True) for key in columns])
    for row in rows:
        sheet.append([_cell(sheet, row.get(key)) for key in columns])


def export_to_excel(messages: list[dict], index: list[dict], kline: list[dict]) -> io.BytesIO:
    # Stream worksheet rows so large exports do not hold a second workbook in memory.
    book = Workbook(write_only=True)
    _sheet(book, "Message Analysis", {
        "time": 22, "sender": 18, "message": 48, "score": 10, "dimension": 14, "reason": 48,
    }, messages)
    _sheet(book, "Relationship Index", {"time": 22, "index": 12}, index)
    _sheet(book, "Kline", {"date": 16, "open": 12, "high": 12, "low": 12, "close": 12}, kline)
    output = io.BytesIO()
    book.save(output)
    output.seek(0)
    return output
