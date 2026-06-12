package main

import (
	"bytes"
	"encoding/json"
	"math"
	"sort"
	"strconv"
	"strings"
)

// deterministicStringify reproduces the platform's canonical JSON form:
// JSON.stringify with recursive alphabetical key sorting, no whitespace,
// and JavaScript-compatible escaping (no HTML escaping).
func deterministicStringify(v interface{}) string {
	var sb strings.Builder
	canonicalize(v, &sb)
	return sb.String()
}

// parseJSONValue decodes raw JSON keeping numbers as json.Number so the
// canonical form mirrors the JS-parsed payload as closely as possible.
func parseJSONValue(raw []byte) (interface{}, error) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v interface{}
	if err := dec.Decode(&v); err != nil {
		return nil, err
	}
	return v, nil
}

func canonicalize(v interface{}, sb *strings.Builder) {
	switch t := v.(type) {
	case nil:
		sb.WriteString("null")
	case bool:
		if t {
			sb.WriteString("true")
		} else {
			sb.WriteString("false")
		}
	case json.Number:
		sb.WriteString(normalizeNumber(string(t)))
	case string:
		writeJSString(t, sb)
	case []interface{}:
		sb.WriteByte('[')
		for i, e := range t {
			if i > 0 {
				sb.WriteByte(',')
			}
			canonicalize(e, sb)
		}
		sb.WriteByte(']')
	case map[string]interface{}:
		keys := make([]string, 0, len(t))
		for k := range t {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		sb.WriteByte('{')
		for i, k := range keys {
			if i > 0 {
				sb.WriteByte(',')
			}
			writeJSString(k, sb)
			sb.WriteByte(':')
			canonicalize(t[k], sb)
		}
		sb.WriteByte('}')
	}
}

// normalizeNumber formats a JSON number token the way ECMAScript's
// Number-to-String does for the common integer / decimal cases.
func normalizeNumber(s string) string {
	f, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return s
	}
	// Integers below 1e21 print without a decimal point or exponent in JS.
	if f == math.Trunc(f) && math.Abs(f) < 1e21 {
		return strconv.FormatFloat(f, 'f', -1, 64)
	}
	return strconv.FormatFloat(f, 'g', -1, 64)
}

// writeJSString escapes a string exactly like JSON.stringify: only ", \, and
// control characters are escaped; all other code points are emitted as UTF-8.
func writeJSString(s string, sb *strings.Builder) {
	sb.WriteByte('"')
	for _, r := range s {
		switch r {
		case '"':
			sb.WriteString("\\\"")
		case '\\':
			sb.WriteString("\\\\")
		case '\b':
			sb.WriteString("\\b")
		case '\f':
			sb.WriteString("\\f")
		case '\n':
			sb.WriteString("\\n")
		case '\r':
			sb.WriteString("\\r")
		case '\t':
			sb.WriteString("\\t")
		default:
			if r < 0x20 {
				h := strconv.FormatInt(int64(r), 16)
				for len(h) < 4 {
					h = "0" + h
				}
				sb.WriteString("\\u")
				sb.WriteString(h)
			} else {
				sb.WriteRune(r)
			}
		}
	}
	sb.WriteByte('"')
}
