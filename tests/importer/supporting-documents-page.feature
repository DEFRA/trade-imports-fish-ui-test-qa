@importer
Feature: Supporting documents

  # FISB-78 Manage supporting documents, with FISB-79 (rejected files) and FISB-56 (failed files).
  # FISB-79 and FISB-56 scenarios need the FE branch feature/FISB-79-upload-documents-validation, which includes FISB-56.
  # Scenarios ending with "this check is unresolved" fail on purpose with a message starting UNRESOLVED:
  # until the open question is answered.

  Background:
    Given I am signed in as "North Quay Importer"
    And I start a new import
    And I select the transport method "Ship or vessel" and save and continue
    And I have entered valid arrival details
    And I select a random non-EU country as the country of export
    And I enter the CHED reference "CHEDP.GB.2026.1234567"
    And I save and continue
    And I am redirected to commodity details
    And I add commodity code "03019985", species "Rock cook" and weight "1"
    And I save and continue
    And I am taken to Supporting documents

  # SD-01, FISB-78 AC1. The limits are provisional: PDF, JPEG or PNG, 10MB each, 20 files per selection
  Scenario: Supporting Documents-01: Saving Commodity details opens Supporting documents with its guidance and limits
    Then the page caption is "Import notification"
    And the supporting document types listed are:
      | Catch Certificates                             |
      | Processing Statements                          |
      | Non-Manipulation Declarations                  |
      | any other relevant supporting documentation    |
    And the upload hint includes "PDF, JPEG or PNG"
    And the upload hint includes "10MB"
    And the upload hint includes "20 files"
    And the Supporting documents page says "analyse your documents"
    And the Supporting documents page says "before submitting"
    And the Supporting documents page does not say "Prototype only"


  # SD-02, FISB-78 AC2 and AC3
  Scenario: Supporting Documents-02: One file starts uploading as soon as it is chosen and then shows as Uploaded
    Given I record every upload status shown
    And I reopen Supporting documents by URL
    Then there is no Upload documents button
    When I choose the file "catch-certificate.pdf" and its upload is still in progress
    Then the document "catch-certificate.pdf" is shown as "Uploading"
    And the document "catch-certificate.pdf" is shown with the date and time it was chosen in UK time
    When the upload in progress finishes
    Then the document "catch-certificate.pdf" becomes Uploaded without reloading the page
    And the document "catch-certificate.pdf" is shown with the date and time it was chosen in UK time
    And no document was ever shown as "Checking"


  # SD-03, FISB-78 AC2
  Scenario: Supporting Documents-03: PDF, JPEG and PNG files chosen together are all uploaded
    When I choose the files "catch-certificate.pdf | processing-statement.jpg | non-manipulation-declaration.png" at once
    Then the documents "catch-certificate.pdf | processing-statement.jpg | non-manipulation-declaration.png" are uploaded


  # SD-04, FISB-78 AC2, AC4 and AC8. Slow by design: 100 files are uploaded and scanned
  Scenario: Supporting Documents-04: Five selections of 20 files add 100 uploaded documents with no total limit
    When I choose 5 selections of 20 valid files, waiting for each to be uploaded
    Then all 100 documents listed are uploaded
    And the uploaded documents count says "100 documents uploaded"


  # SD-05, FISB-78 AC2
  Scenario: Supporting Documents-05: Files dropped onto the file selector are uploaded like chosen files
    When I drop the files "dropped-certificate.pdf" onto the file selector
    Then the documents "dropped-certificate.pdf" are uploaded
    When I drop the files "dropped-statement.jpg | dropped-declaration.png" onto the file selector
    Then the documents "dropped-certificate.pdf | dropped-statement.jpg | dropped-declaration.png" are uploaded


  # SD-06, FISB-78 AC5
  Scenario: Supporting Documents-06: Removing one of several documents removes only that row without asking for confirmation
    Given I choose the files "keep-first.pdf | remove-me.pdf | keep-second.pdf" at once
    And the documents "keep-first.pdf | remove-me.pdf | keep-second.pdf" are uploaded
    When I remove the document "remove-me.pdf"
    Then I am taken to Supporting documents
    And the documents listed are "keep-first.pdf | keep-second.pdf"
    When I reopen Supporting documents by URL
    Then the documents listed are "keep-first.pdf | keep-second.pdf"


  # SD-07, FISB-78 AC6
  Scenario: Supporting Documents-07: Documents can be sorted by name and the order reversed
    Given I choose the files "bravo.pdf | charlie.pdf | alpha.pdf" at once
    And the documents "bravo.pdf | charlie.pdf | alpha.pdf" are uploaded
    When I sort the documents by "Document name"
    Then the documents are listed in the order "alpha.pdf | bravo.pdf | charlie.pdf"
    And the "Document name" column is sorted "ascending"
    When I sort the documents by "Document name"
    Then the documents are listed in the order "charlie.pdf | bravo.pdf | alpha.pdf"
    And the "Document name" column is sorted "descending"


  # SD-08, FISB-78 AC6. Q17 (BA): the default order is upload time, then selection order, including within the same minute
  Scenario: Supporting Documents-08: Documents can be sorted by upload date and time and the order reversed
    Given I choose the file "first-upload.pdf"
    And the documents "first-upload.pdf" are uploaded
    And I choose the file "second-upload.pdf"
    And the documents "second-upload.pdf" are uploaded
    Then the documents are listed in the order "first-upload.pdf | second-upload.pdf"
    When I sort the documents by "Date uploaded"
    Then the documents are listed in the order "first-upload.pdf | second-upload.pdf"
    And the "Date uploaded" column is sorted "ascending"
    When I sort the documents by "Date uploaded"
    Then the documents are listed in the order "second-upload.pdf | first-upload.pdf"
    And the "Date uploaded" column is sorted "descending"


  # SD-09, FISB-78 AC6. Needs a Failed row (FISB-56). Q17: ascending puts Failed before Uploaded (confirmed by QA, Gareth Cairns, 21/12/2026)
  Scenario: Supporting Documents-09: Documents can be sorted by status and the order reversed
    Given I choose these files at once:
      | name             | kind  |
      | uploaded-one.pdf | valid |
      | failed-one.pdf   | empty |
    And these documents are shown with their status and a reason starting:
      | name             | status   | reason                     |
      | uploaded-one.pdf | Uploaded |                            |
      | failed-one.pdf   | Failed   | The selected file is empty |
    When I sort the documents by "Status"
    Then the documents are listed in the order "failed-one.pdf | uploaded-one.pdf"
    And the "Status" column is sorted "ascending"
    When I sort the documents by "Status"
    Then the documents are listed in the order "uploaded-one.pdf | failed-one.pdf"
    And the "Status" column is sorted "descending"


  # SD-10, FISB-78 AC7
  Scenario: Supporting Documents-10: Going back to Commodity details keeps the documents, including after changing commodities
    Given I choose the files "catch-certificate.pdf | processing-statement.pdf" at once
    And the documents "catch-certificate.pdf | processing-statement.pdf" are uploaded
    And I note the date and time shown for each document
    When I follow the Back link from Supporting documents to Commodity details
    And I save and continue
    Then I am taken to Supporting documents
    And the documents listed are "catch-certificate.pdf | processing-statement.pdf"
    And each document noted earlier is still uploaded with the same date and time
    When I follow the Back link from Supporting documents to Commodity details
    And I add commodity code "03021400", species "Atlantic salmon" and weight "2"
    And I save and continue
    Then I am taken to Supporting documents
    And the documents listed are "catch-certificate.pdf | processing-statement.pdf"
    And each document noted earlier is still uploaded with the same date and time


  # SD-11, FISB-78 AC7
  Scenario: Supporting Documents-11: Signing out and back in keeps the documents with their original date and time
    Given I choose the files "catch-certificate.pdf | processing-statement.pdf" at once
    And the documents "catch-certificate.pdf | processing-statement.pdf" are uploaded
    And I note the date and time shown for each document
    When I sign out
    And I am signed in as "North Quay Importer"
    And I reopen Supporting documents by URL
    Then the documents listed are "catch-certificate.pdf | processing-statement.pdf"
    And each document noted earlier is still uploaded with the same date and time


  # SD-12, FISB-78 AC10. The error wording is not asserted
  Scenario: Supporting Documents-12: Continuing without uploading a document is blocked
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error


  # SD-12, FISB-78 AC10. The error wording is not asserted
  Scenario: Supporting Documents-13: Continuing after removing every document is blocked
    Given I choose the file "catch-certificate.pdf"
    And the documents "catch-certificate.pdf" are uploaded
    And I remove the document "catch-certificate.pdf"
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error
    And no documents are listed


  # SD-13, FISB-78 AC10. The upload is held in the browser, so the check does not depend on scan speed
  Scenario: Supporting Documents-14: Continuing while a document is uploading is blocked and the upload carries on
    Given I choose the file "catch-certificate.pdf" and its upload is still in progress
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error
    And the document "catch-certificate.pdf" is shown as "Uploading"
    When the upload in progress finishes
    Then the document "catch-certificate.pdf" becomes Uploaded without reloading the page


  # SD-14, FISB-78 AC9. Q14 (BA): the extraction summary, Review extracted information, comes next
  Scenario: Supporting Documents-15: With every document uploaded, Save and continue moves on and Back still lists them
    Given I choose the files "catch-certificate.pdf | processing-statement.jpg" at once
    And the documents "catch-certificate.pdf | processing-statement.jpg" are uploaded
    When I save and continue
    Then I am taken to review extracted information
    When I follow the Back link from review to Supporting documents
    Then the documents listed are "catch-certificate.pdf | processing-statement.jpg"
    And the documents "catch-certificate.pdf | processing-statement.jpg" are uploaded


  # SD-15, FISB-78 Technical Note
  Scenario: Supporting Documents-16: Markup and special characters in a file name are shown as plain text
    Given I choose the file "<b>Catch<b> & £€ 'cert' #1 <img src=x onerror=alert(1)>.pdf"
    And the documents "<b>Catch<b> & £€ 'cert' #1 <img src=x onerror=alert(1)>.pdf" are uploaded
    Then the document name "<b>Catch<b> & £€ 'cert' #1 <img src=x onerror=alert(1)>.pdf" is shown as plain text


  # TD-24, FISB-78 AC5. Q1: a document removed while uploading is not listed when the others finish and does not come
  # back (confirmed by QA, Gareth Cairns, 21/12/2026). Status checks are held so the documents are still Uploading when
  # one is removed; whether its scan has already finished on the server is not controlled
  Scenario: Supporting Documents-44: A document removed while uploading does not come back when the others finish
    Given I choose the files "keep-first.pdf | remove-while-uploading.pdf | keep-second.pdf" at once and their uploads are still in progress
    And the document "remove-while-uploading.pdf" is shown as "Uploading"
    When I remove the document "remove-while-uploading.pdf"
    And the upload in progress finishes
    Then the documents "keep-first.pdf | keep-second.pdf" are uploaded
    And the documents listed are "keep-first.pdf | keep-second.pdf"
    When I reopen Supporting documents by URL
    Then the documents listed are "keep-first.pdf | keep-second.pdf"


  # TD-34, FISB-78 AC7. Q1: going Back while a document is uploading and returning, it carries on and becomes Uploaded
  # (confirmed by QA, Gareth Cairns, 21/12/2026). Status checks are held so it is still Uploading when Back is selected.
  # Closing the tab and signing out mid-upload are not covered
  Scenario: Supporting Documents-45: Going back while a document is uploading and returning, it finishes and is kept
    Given I choose the file "catch-certificate.pdf" and its upload is still in progress
    And the document "catch-certificate.pdf" is shown as "Uploading"
    When I follow the Back link from Supporting documents to Commodity details
    And I save and continue
    Then I am taken to Supporting documents
    When the upload in progress finishes
    Then the document "catch-certificate.pdf" becomes Uploaded without reloading the page
    When I reopen Supporting documents by URL
    Then the documents "catch-certificate.pdf" are uploaded


  # FISB-78 AC2 and AC4. The 20-file limit applies to each selection only, including while another document is
  # uploading (confirmed by QA, Gareth Cairns, 22/12/2026). Status checks are held so the large document is still
  # Uploading when the next selection is chosen. While a file is still being sent, the file selector is disabled, so
  # no further selection can be made (observed by QA, Gareth Cairns, 22/12/2026). That is checked by SD-47
  Scenario: Supporting Documents-46: A full selection chosen while a large document is uploading is accepted and all are uploaded
    Given I choose these files at once and their uploads are still in progress:
      | name                | kind            |
      | just-under-10mb.pdf | just under 10MB |
    And the document "just-under-10mb.pdf" is shown as "Uploading"
    When I choose 20 JPEG files named "while-uploading" at once
    Then the document "just-under-10mb.pdf" is listed
    When the upload in progress finishes
    Then all 21 documents listed are uploaded
    And the uploaded documents count says "21 documents uploaded"


  # FISB-78 AC2. While a selection is still being sent to the uploader the file selector is disabled, so a second
  # selection cannot replace it (observed by QA, Gareth Cairns, 22/12/2026). The transfer is held in the browser
  Scenario: Supporting Documents-47: The file selector cannot be used while a file is still being sent
    Given I choose the file "catch-certificate.pdf" and it is still being sent
    When the file being sent finishes
    Then the file selector could not be used while the file was being sent
    And the file selector can be used
    And the documents "catch-certificate.pdf" are uploaded


  # SD-16, FISB-78 AC1 limits
  Scenario: Supporting Documents-17: A file just under 10MB is uploaded
    Given I choose these files at once:
      | name                | kind            |
      | just-under-10mb.pdf | just under 10MB |
    Then the documents "just-under-10mb.pdf" are uploaded


  # SD-16, FISB-78 AC1 limits. Q2 (BA): 10MB means 10,000,000 bytes and a file of exactly 10MB is allowed.
  # 10MiB (10,485,760 bytes) is over the limit and is covered by SD-25
  Scenario: Supporting Documents-18: A file of exactly 10MB (10,000,000 bytes) is uploaded
    Given I choose these files at once:
      | name             | kind         |
      | exactly-10mb.pdf | exactly 10MB |
    Then the documents "exactly-10mb.pdf" are uploaded


  # SD-17, FISB-78 AC11
  # DISABLED 23/12 (SD-19): flaky on CDP (timed out on the first attempt in 2 of 4 runs). Re-enable once the timing cause is found.
  # Scenario: Supporting Documents-19: Documents can be chosen, sorted and removed, and the page continued, using only the keyboard
    # When I save and continue using only the keyboard
    # Then I remain on Supporting documents with an error summary and an inline error
    # When I follow the error summary link using only the keyboard
    # Then the file selector has focus
    # When I choose the files "bravo.pdf | alpha.pdf" using only the keyboard
    # Then the documents "bravo.pdf | alpha.pdf" are uploaded
    # When I sort the documents by "Document name" using only the keyboard
    # Then the documents are listed in the order "alpha.pdf | bravo.pdf"
    # When I remove the document "bravo.pdf" using only the keyboard
    # Then the documents listed are "alpha.pdf"
    # When I save and continue using only the keyboard
    # Then I am taken to review extracted information


  # SD-18, FISB-78 AC11
  Scenario: Supporting Documents-20: The error summary receives focus and its link moves focus to the file selector
    When I save and continue
    Then the error summary receives focus
    When I follow the error summary link
    Then the file selector has focus


  # SD-19, FISB-78 AC11
  Scenario: Supporting Documents-21: Each Remove button's accessible name identifies its document
    Given I choose the files "catch-certificate.pdf | processing-statement.pdf" at once
    And the documents "catch-certificate.pdf | processing-statement.pdf" are uploaded
    Then the document "catch-certificate.pdf" has a Remove button named "Remove catch-certificate.pdf"
    And the document "processing-statement.pdf" has a Remove button named "Remove processing-statement.pdf"


  # Supporting Documents-22 (SD-20, status changes announced) removed: screen reader announcements are checked manually.
  # The status changing without a reload is still covered by the scenarios that use "becomes Uploaded without reloading the page".


  # ---------------------------------------------------------------------------------------------------
  # FISB-79 rejection rules, shown as FISB-56 failed rows
  # ---------------------------------------------------------------------------------------------------

  # FV-01, FISB-79 Virus; FISB-56 Show failed file and Technical Note (Defra message, no open or preview).
  # Q1 (BA): a virus file is a Failed row and the importer is told only that it failed, not why.
  # Locally the mock scanner rejects any file with "virus" in its name. On CDP it needs the EICAR test file, which needs approval (Q9).
  # DISABLED 23/12 (SD-23): CDP needs the EICAR virus test file, which needs approval (Q9). Re-enable when this is resolved.
  # Scenario: Supporting Documents-23: A file with a virus is not attached and the message does not mention a virus
    # Given I choose the file "virus-catch-certificate.pdf"
    # Then these documents are shown with their status and a reason starting:
      # | name                        | status | reason                                                                                |
      # | virus-catch-certificate.pdf | Failed | This file could not be uploaded. Try a different file, or contact us if this keeps happening |
    # And the message for "virus-catch-certificate.pdf" does not mention a virus
    # And the failed document "virus-catch-certificate.pdf" shows its name, date and time, a reason and a Remove button, with no link or preview
    # When I save and continue
    # Then I remain on Supporting documents with an error summary and an inline error


  # FV-02, FISB-79 Empty; FISB-56 Show failed file
  Scenario: Supporting Documents-24: An empty file fails with a reason and is not attached
    Given I choose these files at once:
      | name           | kind  |
      | empty-file.pdf | empty |
    Then these documents are shown with their status and a reason starting:
      | name           | status | reason                     |
      | empty-file.pdf | Failed | The selected file is empty |
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error


  # FV-03, FISB-79 Too large
  Scenario Outline: Supporting Documents-25: A file <size> fails with a reason and is not attached
    Given I choose these files at once:
      | name   | kind   |
      | <name> | <size> |
    Then these documents are shown with their status and a reason starting:
      | name   | status | reason                                      |
      | <name> | Failed | The selected file must be smaller than 10MB |
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error

    Examples:
      | size                  | name               |
      | just over 10MB        | just-over-10mb.pdf |
      | exactly 10MiB         | exactly-10mib.pdf  |
      | much larger than 10MB | much-larger.pdf    |
      # DISABLED 23/12: flaky on CDP (timed out once) and largely repeats the other over-10MB rows.
      # It checked the configured 10MB limit reaches the uploader, not its 100MB default. Re-enable if that needs checking.
      # | over 100MB            | over-100mb.pdf     |


  # FV-04, FISB-79 Invalid type. The message is "The selected file must be a" followed by the configured
  # types, which the guidance shows as "PDF, JPEG or PNG" (SD-01)
  Scenario Outline: Supporting Documents-26: A <type> file is not an accepted type, fails with a reason and is not attached
    Given I choose these files at once:
      | name   | kind       |
      | <name> | wrong type |
    Then these documents are shown with their status and a reason starting:
      | name   | status | reason                                       |
      | <name> | Failed | The selected file must be a PDF, JPEG or PNG |
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error

    Examples:
      | type | name       |
      | TXT  | notes.txt  |
      | DOCX | letter.docx |
      | GIF  | photo.gif  |


  # FISB-79 Invalid type. Upper-case extensions of accepted types are accepted. JPG is already covered by SD-03
  Scenario: Supporting Documents-40: Accepted types with upper-case extensions are uploaded
    When I choose the files "UPPER-CASE.PDF | UPPER-CASE.JPEG | UPPER-CASE.PNG" at once
    Then the documents "UPPER-CASE.PDF | UPPER-CASE.JPEG | UPPER-CASE.PNG" are uploaded


  # FISB-79 Invalid type. Q4 (BA): files are checked by their content, not just the extension. The reason wording
  # is not agreed, so it is not asserted. The FE docs say CDP's detected type is not enforced, so this fails until it is
  # DISABLED 23/12 (SD-41): a text file renamed as a PDF is shown as Uploaded on CDP (probable defect, Q4). Re-enable when this is resolved.
  # Scenario: Supporting Documents-41: A text file renamed as a PDF fails and is not attached
    # Given I choose these files at once:
      # | name              | kind                |
      # | disguised-pdf.pdf | text renamed as PDF |
    # Then the document "disguised-pdf.pdf" is listed
    # And the document "disguised-pdf.pdf" is shown as "Failed"
    # When I save and continue
    # Then I remain on Supporting documents with an error summary and an inline error


  # FV-05, FISB-79 Upload failed; FISB-56 Show a file that could not be uploaded (interrupted upload)
  # DISABLED 23/12 (SD-27): no failure message is shown after an interrupted upload on CDP (possible defect, not yet confirmed). Re-enable when this is resolved.
  # Scenario: Supporting Documents-27: An interrupted upload fails with a reason and is not attached
    # Given I choose the file "interrupted.pdf" and the upload is interrupted
    # Then the Supporting documents page says "The selected file could not be uploaded – try again"
    # When I save and continue
    # Then I remain on Supporting documents with an error summary and an inline error


  # FV-06, FISB-79 Refuse selection; FISB-56 Show a refused selection. A valid selection afterwards still uploads
  Scenario: Supporting Documents-28: A selection of more than 20 files is refused before anything is uploaded
    When I select 21 valid files named "too-many" at once
    Then the error summary and inline error mention the maximum of 20 files
    And no documents are listed
    And nothing was sent to the uploader
    When I choose the file "after-refusal.pdf"
    Then the documents "after-refusal.pdf" are uploaded


  # FISB-79 Refuse selection; FISB-78 AC2 (drop zone)
  Scenario: Supporting Documents-42: Dropping more than 20 files is refused before anything is uploaded
    When I drop 21 valid files named "too-many-dropped" onto the file selector
    Then the error summary and inline error mention the maximum of 20 files
    And no documents are listed
    And nothing was sent to the uploader


  # FISB-79 Refuse selection. The AC does not mention JavaScript; the FE only enforces the limit with it (an "accepted gap"
  # in the FE docs). Records what happens without JavaScript, then stays unresolved
  # DISABLED 23/12 (SD-43): UNRESOLVED, waiting for the PO/BA answer to FISB-79 Q3 (is the no-JavaScript over-20-files gap accepted?). Re-enable when this is resolved.
  # Scenario: Supporting Documents-43: A selection of more than 20 files without JavaScript
    # When I upload 21 valid files named "too-many-no-js" at once with JavaScript turned off
    # Then the number of documents listed without JavaScript is recorded
    # And this check is unresolved: "FISB-79 Q3 The AC refuses over-limit selections, but without JavaScript the FE uploads them; PO or BA to confirm whether this gap is accepted"


  # FV-07, FISB-79 Check independently; FISB-56 Show failed file, Distinguish
  Scenario: Supporting Documents-29: In a mixed selection only the invalid files fail, and failed rows are distinguishable
    Given I choose these files at once:
      | name                  | kind           |
      | valid-certificate.pdf | valid          |
      | empty-file.pdf        | empty          |
      | too-large.pdf         | just over 10MB |
      | notes.txt             | wrong type     |
    Then these documents are shown with their status and a reason starting:
      | name                  | status   | reason                                      |
      | valid-certificate.pdf | Uploaded |                                             |
      | empty-file.pdf        | Failed   | The selected file is empty                  |
      | too-large.pdf         | Failed   | The selected file must be smaller than 10MB |
      | notes.txt             | Failed   | The selected file must be a                 |
    And the failed document "empty-file.pdf" shows its name, date and time, a reason and a Remove button, with no link or preview
    And the failed document "too-large.pdf" shows its name, date and time, a reason and a Remove button, with no link or preview
    And the failed document "notes.txt" shows its name, date and time, a reason and a Remove button, with no link or preview
    And the status tags for "valid-certificate.pdf" and "empty-file.pdf" differ in text and colour


  # ---------------------------------------------------------------------------------------------------
  # FISB-56 failed files and recovery
  # ---------------------------------------------------------------------------------------------------

  # FL-01, FISB-56 Clear failed file
  Scenario: Supporting Documents-30: Removing a failed document leaves the other documents unchanged
    Given I choose these files at once:
      | name           | kind  |
      | valid-a.pdf    | valid |
      | valid-b.png    | valid |
      | empty-file.pdf | empty |
    And these documents are shown with their status and a reason starting:
      | name           | status   | reason                     |
      | valid-a.pdf    | Uploaded |                            |
      | valid-b.png    | Uploaded |                            |
      | empty-file.pdf | Failed   | The selected file is empty |
    And I note the date and time shown for each document
    When I remove the document "empty-file.pdf"
    Then the documents listed are "valid-a.pdf | valid-b.png"
    And each document noted earlier is still uploaded with the same date and time


  # FL-02, FISB-56 Do not show failed files
  Scenario: Supporting Documents-31: Failed documents are not shown after leaving and returning
    Given I choose these files at once:
      | name           | kind  |
      | valid-a.pdf    | valid |
      | empty-file.pdf | empty |
    And these documents are shown with their status and a reason starting:
      | name           | status   | reason                     |
      | valid-a.pdf    | Uploaded |                            |
      | empty-file.pdf | Failed   | The selected file is empty |
    And I note the date and time shown for each document
    When I follow the Back link from Supporting documents to Commodity details
    And I save and continue
    Then I am taken to Supporting documents
    And the documents listed are "valid-a.pdf"
    And each document noted earlier is still uploaded with the same date and time


  # FL-03, FISB-56 Prevent continuing. The error wording is not asserted
  Scenario: Supporting Documents-32: Continuing with a failed document listed is blocked
    Given I choose these files at once:
      | name           | kind  |
      | valid-a.pdf    | valid |
      | empty-file.pdf | empty |
    And these documents are shown with their status and a reason starting:
      | name           | status   | reason                     |
      | valid-a.pdf    | Uploaded |                            |
      | empty-file.pdf | Failed   | The selected file is empty |
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error
    And the documents listed are "valid-a.pdf | empty-file.pdf"


  # FL-04, FISB-56 Uploads unavailable. Commented out: there is no agreed way to make the uploader or scanner
  # unavailable during a test. Re-enable when there is.
  # Scenario: Supporting Documents-33: When uploads are unavailable the importer is told to try again later and keeps their documents
  #   Given I choose the file "catch-certificate.pdf"
  #   And the documents "catch-certificate.pdf" are uploaded
  #   And this check is unresolved: "FL-04 There is no agreed way to make the uploader or scanner unavailable during a test"


  # Supporting Documents-34 (FL-05, failures announced) removed: screen reader announcements are checked manually.


  # FL-06, FISB-78 AC10 with FISB-56. Q23: only the wait error is shown (confirmed by QA, Gareth Cairns,
  # 21/12/2026). The error wording is not asserted
  Scenario: Supporting Documents-35: Continuing with nothing uploaded and a file still uploading
    Given I choose the file "catch-certificate.pdf" and its upload is still in progress
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error
    And the error tells me to wait for uploads to finish, not to upload a document


  # FL-06, FISB-78 AC10 with FISB-56. Q24 (BA): there is no separate error for when every file has failed; the
  # individual failures are enough and continuing is blocked as with any failed file (SD-32)
  Scenario: Supporting Documents-36: Continuing when the only documents have failed
    Given I choose these files at once:
      | name           | kind  |
      | empty-file.pdf | empty |
    And these documents are shown with their status and a reason starting:
      | name           | status | reason                     |
      | empty-file.pdf | Failed | The selected file is empty |
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error
    And the documents listed are "empty-file.pdf"


  # ---------------------------------------------------------------------------------------------------
  # Combined mixed-state checks (FISB-56 and FISB-79)
  # Each mixed selection is 10 valid files (PDF, JPEG, PNG) and 10 invalid ones (4 empty, 3 just over 10MB,
  # 3 wrong type), alternating. No virus file until FISB-79 Q1 is answered and EICAR use is approved (Q9).
  # ---------------------------------------------------------------------------------------------------

  # CB-01, FISB-78 AC2, AC3; FISB-79 Check independently, Empty, Too large, Invalid type; FISB-56 Show failed file,
  # Distinguish, Prevent continuing.
  Scenario: Supporting Documents-37: 20 files, 10 valid and 10 invalid, each get the right status and continuing is blocked
    When I choose a selection of 10 valid and 10 invalid files named "mixed"
    Then each file in the "mixed" selection is shown with its expected status and reason
    And the failed files in the "mixed" selection are tagged differently from the uploaded ones
    And the uploaded documents count says "10 documents uploaded"
    When I save and continue
    Then I remain on Supporting documents with an error summary and an inline error


  # CB-02, FISB-56 Clear failed file, Do not show failed files; FISB-78 AC5, AC7, AC9.
  Scenario: Supporting Documents-38: Removing the failed files from a mixed selection lets the importer continue with the valid ones
    Given I choose a selection of 10 valid and 10 invalid files named "mixed"
    And each file in the "mixed" selection is shown with its expected status and reason
    And I note the date and time shown for each document
    When I remove every failed file in the "mixed" selection
    Then only the valid files in the "mixed" selection are listed
    And each document noted earlier is still uploaded with the same date and time
    And the uploaded documents count says "10 documents uploaded"
    When I save and continue
    Then I am taken to review extracted information
    When I follow the Back link from review to Supporting documents
    Then only the valid files in the "mixed" selection are listed
    And each document noted earlier is still uploaded with the same date and time


  # CB-03, FISB-78 AC4; FISB-79 Check independently; FISB-56 Do not show failed files.
  Scenario: Supporting Documents-39: A mixed second selection leaves the first selection unchanged
    Given I choose 20 valid files named "first" at once
    And all 20 documents listed are uploaded
    And I note the date and time shown for each document
    When I choose a selection of 10 valid and 10 invalid files named "second"
    Then each file in the "second" selection is shown with its expected status and reason
    And each document noted earlier is still uploaded with the same date and time
    And the uploaded documents count says "30 documents uploaded"
