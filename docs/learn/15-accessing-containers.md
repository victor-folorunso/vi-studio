# Reaching other containers

## Using id for Cross-Container Access

```vi
text_input:
  type: input
  id: user_input_123

add_button:
  type: button
  on_click: process(text_input.id(user_input_123).text_content)
```

## Simplified Access (Same Scope)

When both containers are in the same parent at the same level:

```vi
submit_button:
  on_click: process(text_input.text_content)
```

## Accessing Nested Private Containers

If a container is locally scoped, access it relative to its public parent:

```vi
public_parent:
  children: [private_child]
  
  private_child:
    text_content: "Secret"

<# Access from outside #>
other_container:
  on_click: display(public_parent.private_child.text_content)
```

## Try it

Press **Try it** to run an example in the phone, then change it.

### Read one container from another

```vi
say_hello():
  greeting:
    text_content: "Hello, {name_input.text_content}!"

main main_screen:
  children: [name_input, hello_button, greeting]

hello_button:
  type: button
  width: 40
  text_content: "Say hello"
  on_click: say_hello()

name_input:
  type: input
  placeholder: "Your name"
  width: 90

greeting:
  height: 10
  text_font_size: 20
  align_children: center
```
