# Behavioral Dataset Validation & Quality Report

- **Dataset shape:** (330452, 20)
- **Unique users:** 1000
- **Duplicate user-date keys:** 0
- **Missing user/date key values:** 0
- **Missing feature values:** 0
- **Negative numeric feature values:** 0
- **Non-integer count/total columns:** None
- **Assumed internal email domain:** dtaa.com
- **Assumed business hours:** [08:00, 18:00)

## Logical feature checks

- PASS: after_hours_login <= login_count
- PASS: weekend_login <= login_count
- PASS: usb_after_hours <= usb_connect_count
- PASS: usb_weekend_count <= usb_connect_count
- PASS: file_after_hours <= file_copy_count
- PASS: file_weekend_count <= file_copy_count
- PASS: external_email_count <= email_count
- PASS: email_after_hours <= email_count
- PASS: email_weekend_count <= email_count

## Validation status

**PASSED:** All implemented quality checks passed. Review the assumptions above before modeling.
