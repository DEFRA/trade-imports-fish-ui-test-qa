@importer
Feature: Consignment details page - arrival and additional details

  # Every scenario starts on the Consignment details page, reached by signing in, starting a new import
  # and saving a transport method. The error text is provisional until content review,
  # so these checks will need updating when the final wording is agreed

  Background:
    Given I am signed in as "North Quay Importer"
    And I start a new import
    And I select the transport method "Ship or vessel" and save and continue

  # --- Page content ---

  Scenario: Consignment Details-01: The page asks for the port of entry, arrival date and arrival time
    Then I am on the consignment details page
    And the page heading is "Consignment details"


  # --- All arrival details missing ---

  @db
  Scenario: Consignment Details-02: Saving without any arrival details shows an error for each field
    When I save and continue
    Then I am on the consignment details page
    And the error summary says "Select a port of entry from the list"
    And the error summary says "Enter the expected date of arrival"
    And the error summary says "Enter the expected time of arrival"
    And the field errors say "Select a port of entry from the list", "Enter the expected date of arrival" and "Enter the expected time of arrival"
    And the "country-of-export" error links to the field and says "Select a country of export from the list"
    And the draft in the database has no consignment details


  # --- Port of entry ---

  # Show the current port options
  # This is the list at the time of writing, not a rule. It comes from MDM and will be narrowed later
  Scenario: Consignment Details-03: The port of entry list shows the current ports
    Then the port of entry options are "Dover, Felixstowe, Grimsby, Hull, Immingham, Liverpool, Portsmouth, Tilbury"


  @db
  Scenario: Consignment Details-04: Saving without a port of entry shows an error
    When I enter the arrival date of "tomorrow"
    And I enter the arrival time hour "09" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "Select a port of entry from the list"
    And the field error says "Select a port of entry from the list"
    And the draft in the database has no consignment details


  # --- Arrival date ---

  @db
  Scenario: Consignment Details-05: Saving without an arrival date shows an error
    When I select the port of entry "Dover"
    And I enter the arrival time hour "09" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "Enter the expected date of arrival"
    And the field error says "Enter the expected date of arrival"
    And the draft in the database has no consignment details


  # Reject incomplete, malformed or impossible arrival dates
  # A real date has a real day and month, a 4-digit year and all three parts
  @db
  Scenario Outline: Consignment Details-06: An invalid arrival date shows an error
    When I select the port of entry "Dover"
    And I enter the arrival date day "<day>" month "<month>" year "<year>"
    And I enter the arrival time hour "09" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "<error>"
    And the draft in the database has no consignment details

    Examples:
      | day | month | year | error                                                      |
      | 31  | 2     | 2027 | The expected date of arrival must be a real date           |
      | 0   | 1     | 2027 | The expected date of arrival must be a real date           |
      | 32  | 1     | 2027 | The expected date of arrival must be a real date           |
      | 1   | 13    | 2027 | The expected date of arrival must be a real date           |
      | 1   | 0     | 2027 | The expected date of arrival must be a real date           |
      | ab  | 1     | 2027 | The expected date of arrival must be a real date           |
      | 1   | 1     | 27   | Year must include 4 numbers                                |
      |     | 1     | 2027 | The expected date of arrival must include a day            |
      | 1   |       | 2027 | The expected date of arrival must include a month          |
      | 1   | 1     |      | The expected date of arrival must include a year           |
      | 5   |       |      | The expected date of arrival must include a month and year |


  @db
  Scenario: Consignment Details-07: An arrival date in the past is rejected
    When I select the port of entry "Dover"
    And I enter the arrival date of "yesterday"
    And I enter the arrival time hour "09" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "The expected date and time of arrival must be at least 2 hours in the future"
    And the draft in the database has no consignment details


  @db
  Scenario: Consignment Details-08: An arrival just inside the one-year limit is accepted
    When I select the port of entry "Dover"
    And I enter the arrival date of "the day before the one-year arrival limit"
    And I enter the arrival time hour "12" minute "00"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am redirected to commodity details
    And the draft in the database holds the consignment details I entered


  @db
  Scenario: Consignment Details-09: An arrival beyond the one-year limit is rejected
    When I select the port of entry "Dover"
    And I enter the arrival date of "the day after the one-year arrival limit"
    And I enter the arrival time hour "12" minute "00"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "The expected date and time of arrival must be no more than 1 year in the future"
    And the draft in the database has no consignment details


  # --- Arrival time ---

  # Show a 24-hour arrival time example
  # The hint tells the user to use the 24-hour clock
  Scenario: Consignment Details-10: The arrival time hint gives a 24-hour clock example
    Then the arrival time hint says "For example, 09:30 or 14:30"


  @db
  Scenario: Consignment Details-11: Saving without an arrival time shows an error
    When I select the port of entry "Dover"
    And I enter the arrival date of "tomorrow"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "Enter the expected time of arrival"
    And the field error says "Enter the expected time of arrival"
    And the draft in the database has no consignment details


  # Reject incomplete or out-of-range arrival times
  # The hour must be 0 to 23 and the minute 0 to 59, with both parts entered
  @db
  Scenario Outline: Consignment Details-12: An invalid arrival time shows an error
    When I select the port of entry "Dover"
    And I enter the arrival date of "tomorrow"
    And I enter the arrival time hour "<hour>" minute "<minute>"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "<error>"
    And the draft in the database has no consignment details

    Examples:
      | hour | minute | error                                                             |
      | 24   | 00     | Enter a time using an hour from 0 to 23 and a minute from 0 to 59 |
      | -1   | 30     | Enter a time using an hour from 0 to 23 and a minute from 0 to 59 |
      | 09   | 60     | Enter a time using an hour from 0 to 23 and a minute from 0 to 59 |
      | 09   | ab     | Enter a time using an hour from 0 to 23 and a minute from 0 to 59 |
      |      | 30     | The expected time of arrival must include an hour                 |
      | 09   |        | The expected time of arrival must include a minute                |


  # Entering midnight today shows the two-hour minimum notice error
  # Today at 00:00 is always in the past, whatever time the test runs, so it never depends on the clock
  @db
  Scenario: Consignment Details-13: An arrival time earlier today is rejected
    When I select the port of entry "Dover"
    And I enter the arrival date of "today"
    And I enter the arrival time hour "00" minute "00"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "The expected date and time of arrival must be at least 2 hours in the future"
    And the draft in the database has no consignment details


  # An arrival 119 minutes ahead shows the minimum notice error and blocks continuing
  # The service needs more than 2 hours' notice. Seconds are dropped when a time is typed, so 119 minutes
  # is always under the cutoff and 180 minutes always over it, whatever second the test runs
  @db
  Scenario: Consignment Details-14: An arrival just under 2 hours from now is rejected
    When I select the port of entry "Dover"
    And I enter an arrival date and time 119 minutes from now
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "The expected date and time of arrival must be at least 2 hours in the future"
    And the draft in the database has no consignment details


  @db
  Scenario: Consignment Details-15: An arrival more than 2 hours from now is accepted
    When I select the port of entry "Dover"
    And I enter an arrival date and time 180 minutes from now
    And I select a random EU country as the country of export
    And I save and continue
    Then I am redirected to commodity details
    And the draft in the database holds the consignment details I entered


  @db
  Scenario: Consignment Details-16: Today is accepted with a time more than 2 hours ahead
    When I select the port of entry "Dover"
    And I enter today as the arrival date with a time 3 hours from now
    And I select a random EU country as the country of export
    And I save and continue
    Then I am redirected to commodity details
    And the draft in the database holds the consignment details I entered


  # Accept both the first (00:00) and last (23:59) minute of the day
  # The day after tomorrow keeps both times outside the two-hour notice window, even late in the evening
  @db
  Scenario Outline: Consignment Details-17: Arrival times across the 24-hour clock are accepted
    When I select the port of entry "Dover"
    And I enter the arrival date of "the day after tomorrow"
    And I enter the arrival time hour "<hour>" minute "<minute>"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am redirected to commodity details
    And the draft in the database holds the consignment details I entered

    Examples:
      | hour | minute |
      | 00   | 00     |
      | 23   | 59     |


  # --- UK clock changes ---

  @db
  Scenario: Consignment Details-18: A nonexistent arrival time is rejected when the UK clocks go forward
    When I select the port of entry "Portsmouth"
    And I enter the arrival date of "the next UK spring clock change"
    And I enter the arrival time hour "01" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am on the consignment details page
    And the error summary says "The expected time of arrival does not exist on this date because the UK clocks go forward"
    And the field error says "The expected time of arrival does not exist on this date because the UK clocks go forward"
    And the draft in the database has no consignment details


  @db
  Scenario: Consignment Details-19: A repeated arrival time is accepted when the UK clocks go back
    When I select the port of entry "Portsmouth"
    And I enter the arrival date of "the next UK autumn clock change"
    And I enter the arrival time hour "01" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am redirected to commodity details
    When I reopen the consignment details page
    Then the arrival date is the date I entered
    And the arrival time is hour "01" minute "30"
    And the draft in the database holds the consignment details I entered
    And the arrival in the database is at "00:30" UTC on the date I entered


  # --- Saving and amending ---

  # After saving, the port, date and time are still shown when the draft is reopened
  # Reopening the page goes straight to the saved draft, which shows what was saved
  @db
  Scenario: Consignment Details-20: Valid arrival details are saved and the user moves on
    When I select the port of entry "Felixstowe"
    And I enter the arrival date of "tomorrow"
    And I enter the arrival time hour "14" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am redirected to commodity details
    When I reopen the consignment details page
    Then the port of entry is "Felixstowe"
    And the arrival date is the date I entered
    And the arrival time is hour "14" minute "30"
    And the draft in the database holds the consignment details I entered


  @db
  Scenario: Consignment Details-21: Single-digit arrival date and time inputs are accepted and saved
    When I select the port of entry "Dover"
    And I enter the arrival date of "the next arrival date with a single-digit day and month"
    And I enter the arrival time hour "1" minute "1"
    And I select a random EU country as the country of export
    And I save and continue
    Then I am redirected to commodity details
    When I reopen the consignment details page
    Then the arrival date is the date I entered
    And the arrival time is hour "01" minute "01"
    And the draft in the database holds the consignment details I entered


  @db
  Scenario: Consignment Details-22: Arrival details can be changed and saved again before submission
    Given I select the port of entry "Dover"
    And I enter the arrival date of "tomorrow"
    And I enter the arrival time hour "09" minute "30"
    And I select a random EU country as the country of export
    And I save and continue
    When I reopen the consignment details page
    And I select the port of entry "Tilbury"
    And I enter the arrival time hour "18" minute "45"
    And I save and continue
    Then I am redirected to commodity details
    When I reopen the consignment details page
    Then the port of entry is "Tilbury"
    And the arrival date is the date I entered
    And the arrival time is hour "18" minute "45"
    And the draft in the database holds the consignment details I entered


  # --- Country of export and CHED reference ---

  @db
  Scenario: Consignment Details-23: Saving without a country of export blocks progress
    Given I have entered valid arrival details
    When I save and continue
    Then I am on the consignment details page
    And the "country-of-export" error links to the field and says "Select a country of export from the list"
    And the draft in the database has no consignment details


  @db
  Scenario: Consignment Details-24: An EU country is saved without a CHED reference
    Given I have entered valid arrival details
    When I select a random EU country as the country of export
    Then the CHED reference field is hidden
    When I save and continue
    Then I am redirected to commodity details
    When I reopen the consignment details page
    Then the selected country of export is the one I chose
    And the CHED reference field is hidden
    And the draft in the database holds the consignment details I entered


  @db
  Scenario: Consignment Details-25: A non-EU country shows CHED guidance and cannot be saved without a reference
    Given I have entered valid arrival details
    When I select a random non-EU country as the country of export
    Then the CHED reference field contains ""
    And the CHED reference field has an example and keyboard-accessible TRACES NT guidance
    When I save and continue
    Then I am on the consignment details page
    And the "ched-reference" error links to the field and says "Enter a CHED reference"
    And the draft in the database has no consignment details


  @db
  Scenario: Consignment Details-26: A non-EU country and a valid CHED-P are shown again after saving
    Given I have entered valid arrival details
    When I select a random non-EU country as the country of export
    And I enter the CHED reference "CHEDP.GB.2026.1234567"
    And I save and continue
    Then I am redirected to commodity details
    When I reopen the consignment details page
    Then the selected country of export is the one I chose
    And the CHED reference field contains "CHEDP.GB.2026.1234567"
    And the draft in the database holds the consignment details I entered


  @db
  Scenario Outline: Consignment Details-27: An invalid CHED reference blocks progress
    Given I have entered valid arrival details
    When I select a random non-EU country as the country of export
    And I enter the CHED reference "<reference>"
    And I save and continue
    Then I am on the consignment details page
    And the "ched-reference" error links to the field and says "Enter a CHED reference in the correct format, like CHEDP.GB.2026.1234567"
    And the draft in the database has no consignment details

    Examples:
      | reference            |
      | CHEDP.GB2026.1234567  |
      | CHEDP.GB.2026.123456  |
      | CHEDD.GB.2026.1234567 |
      | CHEDP.FR.2026.1234567 |


  @db
  Scenario: Consignment Details-28: Returning to the non-EU country without saving an EU country restores the saved CHED reference
    Given I have entered valid arrival details
    When I select a random non-EU country as the country of export
    And I enter the CHED reference "CHEDP.GB.2026.1234567"
    And I save and continue
    Then I am redirected to commodity details
    When I reopen the consignment details page
    Then the selected country of export is the one I chose
    And the CHED reference field contains "CHEDP.GB.2026.1234567"
    When I select a random EU country as the country of export
    Then the CHED reference field is hidden
    When I select the same non-EU country again as the country of export
    Then the CHED reference field contains "CHEDP.GB.2026.1234567"
    And the draft in the database holds the consignment details I entered