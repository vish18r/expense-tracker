package com.expensetracker.api.rest.receipt;

import com.expensetracker.api.rest.receipt.dto.ReceiptParseRequest;
import com.expensetracker.api.rest.receipt.dto.ReceiptParseResponse;
import com.expensetracker.core.service.receipt.ReceiptParser;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Parses on-device OCR text of a receipt. Stateless: the text is neither stored nor logged. */
@RestController
public class ReceiptController {

    private final ReceiptParser receiptParser;

    public ReceiptController(ReceiptParser receiptParser) {
        this.receiptParser = receiptParser;
    }

    @PostMapping(path = "/api/receipts/parse",
            consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ReceiptParseResponse> parse(@Valid @RequestBody ReceiptParseRequest request) {
        return ResponseEntity.ok(receiptParser.parse(request.text()));
    }
}
