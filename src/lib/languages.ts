import { LanguageMeta } from "../types";

export const LANGUAGES: LanguageMeta[] = [
  {
    id: "Python",
    name: "Python",
    icon: "code",
    placeholder: "Write or paste Python code...",
    sampleCode: `def factorial(n):
    if n == 0:
        return 1
    else:
        return n * factorial(n-1)

num = int(input("Enter a number: "))
if num < 0:
    print("Factorial does not exist")
else:
    print("Factorial of", num, "is", factorial(num))`
  },
  {
    id: "JavaScript",
    name: "JavaScript",
    icon: "javascript",
    placeholder: "Write or paste JavaScript/ES6 code...",
    sampleCode: `function executeCalculations(inputString) {
  // Vulnerability: Unsafe eval statement executes arbitrary untrusted strings
  try {
    let result = eval(inputString);
    console.log("Calculation Result: " + result);
    return result;
  } catch (error) {
    return "Error: " + error.message;
  }
}

const userInput = "2 + 2; delete window.location;"; // Safe demo payload
executeCalculations(userInput);`
  },
  {
    id: "TypeScript",
    name: "TypeScript",
    icon: "terminal",
    placeholder: "Write or paste TypeScript code...",
    sampleCode: `interface UserSession {
  id: string;
  token?: string;
  isActive: boolean;
}

// Logical error: Missing null checking on the nested object return
function inspectSession(sessions: UserSession[]): string {
  const activeSession = sessions.find(s => s.isActive);
  
  // Potential runtime error: Cannot read properties of undefined (reading 'toUpperCase')
  return activeSession.token.toUpperCase();
}`
  },
  {
    id: "Java",
    name: "Java",
    icon: "coffee",
    placeholder: "Write or paste Java code...",
    sampleCode: `import java.util.List;

public class ProfileManager {
    // Vuln: Directly accessing first list element without boundary/size checking
    public String getPrimaryEmail(List<String> emails) {
        String primary = emails.get(0); // Crashes with IndexOutOfBoundsException if empty
        if (primary == null) {
            return "no-reply@domain.com";
        }
        return primary.trim();
    }
}`
  },
  {
    id: "C++",
    name: "C++",
    icon: "memory",
    placeholder: "Write or paste C++ code...",
    sampleCode: `#include <iostream>
#include <vector>

void processScores() {
    std::vector<int> scores = {98, 87, 93};
    
    // Out-of-bounds lookup vulnerability: Accessing elements beyond vector dimensions
    for (int i = 0; i <= 3; ++i) {
        std::cout << "Score " << i << ": " << scores[i] << std::endl;
    }
}`
  },
  {
    id: "Rust",
    name: "Rust",
    icon: "build",
    placeholder: "Write or paste Rust code...",
    sampleCode: `fn main() {
    let mut numbers = vec![1, 2, 3];
    
    // Rust Borrow Checker Violation: simultaneous mutable and immutable borrows
    let ref_immut = &numbers;
    let ref_mut = &mut numbers;
    
    ref_mut.push(4);
    println!("Vector dimensions: {:?}", ref_immut);
}`
  },
  {
    id: "SQL",
    name: "SQL",
    icon: "database",
    placeholder: "Write or paste SQL statement...",
    sampleCode: `-- SQL Injection vulnerability via simple dynamic query embedding
SELECT * FROM developers 
WHERE email = '` + "`" + `+ user_input +` + "`" + `' 
AND api_key = '` + "`" + `+ user_token +` + "`" + `';`
  }
];
